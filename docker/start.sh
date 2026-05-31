#!/bin/sh
set -e

cd /app/api

echo "=== AquaManager: aguardando PostgreSQL e aplicando migrações ==="
ok=0
i=1
while [ "$i" -le 30 ]; do
  if npx prisma migrate deploy; then
    ok=1
    echo "=== Migrações aplicadas com sucesso ==="
    break
  fi
  echo "Tentativa $i/30: banco ainda indisponível ou migrate falhou — aguardando 2s..."
  i=$((i + 1))
  sleep 2
done

if [ "$ok" -ne 1 ]; then
  echo "ERRO: não foi possível aplicar migrações (verifique DATABASE_URL e se o Postgres está acessível)."
  exit 1
fi

echo "=== Iniciando API (Node) e nginx (web) ==="
node dist/server.js &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT TERM INT

exec nginx -g 'daemon off;'
