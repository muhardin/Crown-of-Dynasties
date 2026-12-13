#!/bin/bash
# Makes .env with new random secrets. Usage: ./setup.sh game.example.com
set -euo pipefail
cd "$(dirname "$0")"
[ $# -eq 1 ] || { echo "Usage: ./setup.sh <domain, for example game.example.com>"; exit 1; }
[ ! -e .env ] || { echo ".env already exists. It holds the secrets of the running server, so it is not replaced."; exit 1; }
s() { openssl rand -hex "$1"; }
umask 077
cat > .env <<V
DOMAIN=$1
DB_PASSWORD=$(s 24)
SERVER_KEY=$(s 16)
HTTP_KEY=$(s 24)
SESSION_KEY=$(s 32)
REFRESH_KEY=$(s 32)
CONSOLE_USER=admin
CONSOLE_PASSWORD=$(s 16)
CONSOLE_KEY=$(s 32)
MFA_KEY=$(s 16)
WEB_TOPUP_SECRET=$(s 32)
# Account ids of the game masters, separated by commas
MODERATORS=
BACKUP_HOURS=6
V
mkdir -p backups
chmod 700 backups
echo "Made .env for $1. Keep a copy in a safe place. Never put it in the game or in a public place."
