#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

HOST_IP="$(ip route show default 2>/dev/null | awk '/default/ {print $3; exit}')"
if [[ -n "${HOST_IP:-}" ]]; then
  if curl -fsS "http://${HOST_IP}:3000/health/ready" >/dev/null 2>&1; then
    export LASO_API_BASE_URL="http://${HOST_IP}:3000/api/v1"
  fi
fi

echo "Starting LaSO Laravel Admin on http://127.0.0.1:8000 (API: ${LASO_API_BASE_URL:-http://172.29.192.1:3000/api/v1})"
export PHP_CLI_SERVER_WORKERS=4
cd "$SCRIPT_DIR/public"
exec php8.4 \
  -d opcache.enable=1 \
  -d opcache.enable_cli=1 \
  -d opcache.memory_consumption=128 \
  -d opcache.max_accelerated_files=16229 \
  -d opcache.revalidate_freq=5 \
  -S 0.0.0.0:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
