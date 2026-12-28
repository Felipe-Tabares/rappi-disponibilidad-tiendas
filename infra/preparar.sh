#!/bin/bash
# Primer arranque (Ubuntu 26.04): SSH solo con intercambio de llaves postcuántico, Docker con compose y la carpeta de la app.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive

cat > /etc/ssh/sshd_config.d/10-postcuantico.conf <<'SSH'
# Solo intercambio de llaves híbrido postcuántico (ML-KEM y NTRU Prime con X25519)
KexAlgorithms mlkem768x25519-sha256,sntrup761x25519-sha512
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
SSH
sshd -t
systemctl reload ssh || systemctl reload sshd || true

for i in 1 2 3 4 5; do apt-get update && break || sleep 10; done
apt-get install -y docker.io docker-compose-v2 rsync || apt-get install -y docker.io docker-compose rsync
systemctl enable --now docker
usermod -aG docker ubuntu
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
mkdir -p /opt/app && chown ubuntu:ubuntu /opt/app
docker pull caddy:2
touch /opt/listo
