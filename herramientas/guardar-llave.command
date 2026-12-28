#!/bin/bash
# Pide la llave de OpenRouter sin mostrarla, revisa el formato y la guarda.
cd "$(dirname "$0")/.." || exit 1
umask 077; mkdir -p .secretos; clear
echo "1. Copie la llave en OpenRouter (empieza por sk-or-v1-)"
echo "2. Vuelva a esta ventana, pegue con Cmd + V y oprima Enter"
echo "   (no se vera nada al pegar: es normal)"
while true; do
  echo; read -rs -p "Llave: " K || exit 1; echo
  K=$(printf %s "$K" | tr -d '[:space:]')
  if [[ $K =~ ^sk-or-v1-[A-Za-z0-9]+$ ]]; then
    printf %s "$K" > .secretos/openrouter.key; echo "LISTO: la llave quedo guardada. Puede cerrar esta ventana."; break
  fi
  echo "Eso no es una llave de OpenRouter. Copiela de nuevo e intente otra vez."
done
