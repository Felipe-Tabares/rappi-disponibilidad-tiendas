#!/bin/bash
# Publica la app en el subdominio. Uso: ./desplegar.sh
# Sube servidor/ (compose y Caddyfile), sitio/ (tablero estático), api/ si existe y datos/publicar/ si existe.
set -euo pipefail
cd "$(dirname "$0")"
IP=$(terraform -chdir=infra output -raw ip_publica)
DOMINIO=$(terraform -chdir=infra output -raw subdominio)
LLAVE=infra/rappi-prueba.pem
OPC="-i $LLAVE -o UserKnownHostsFile=infra/known_hosts -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 -o KexAlgorithms=mlkem768x25519-sha256,sntrup761x25519-sha512"
SSH="ssh $OPC ubuntu@$IP"

mkdir -p .secretos && chmod 700 .secretos

echo "Esperando a que el servidor termine de prepararse..."
for _ in $(seq 1 60); do $SSH 'test -f /opt/listo' 2>/dev/null && break; sleep 5; done
$SSH 'test -f /opt/listo' || { echo "El servidor no terminó de prepararse"; exit 1; }

echo "Subiendo archivos..."
rsync -az --delete -e "ssh $OPC" --exclude sitio --exclude api --exclude datos --exclude .env servidor/ "ubuntu@$IP:/opt/app/"
rsync -az --delete -e "ssh $OPC" sitio/ "ubuntu@$IP:/opt/app/sitio/"
PERFIL=""
if [ -d api ]; then
  rsync -az --delete -e "ssh $OPC" --exclude __pycache__ --exclude .venv api/ "ubuntu@$IP:/opt/app/api/"
  PERFIL="--profile api"
fi
$SSH 'mkdir -p /opt/app/datos'
[ -d datos/publicar ] && rsync -az --delete -e "ssh $OPC" datos/publicar/ "ubuntu@$IP:/opt/app/datos/"

echo "Configurando..."
{
  echo "DOMINIO=$DOMINIO"
  if [ -f .secretos/openrouter.key ]; then echo "OPENROUTER_API_KEY=$(cat .secretos/openrouter.key)"; fi
} | $SSH 'umask 077 && cat > /opt/app/.env'
$SSH "docker run --rm -e DOMINIO=$DOMINIO -v /opt/app/Caddyfile:/etc/caddy/Caddyfile:ro caddy:2 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null" \
  || { echo "El Caddyfile no es válido"; exit 1; }

echo "Levantando servicios..."
$SSH "cd /opt/app && docker compose $PERFIL up -d --build --remove-orphans && docker compose $PERFIL up -d --force-recreate"  # recrear: el Caddyfile montado cambia de archivo al subirlo

echo "Verificando https://$DOMINIO ..."
for _ in $(seq 1 30); do curl -fsS "https://$DOMINIO/salud" >/dev/null 2>&1 && break; sleep 3; done
curl -fsS "https://$DOMINIO/salud" >/dev/null || { $SSH 'cd /opt/app && docker compose logs --tail 40 caddy'; exit 1; }
CODIGO=$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMINIO/")
echo "Página: $CODIGO (debe ser 200)"
[ "$CODIGO" = 200 ] && echo "Listo: https://$DOMINIO"
