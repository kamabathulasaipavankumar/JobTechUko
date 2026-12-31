#!/usr/bin/env bash
# CI only: make sure nothing still listens on a port before Playwright starts its
# own server there (playwright.config.ts never reuses one: reuseExistingServer
# false). A run that was stopped or timed out can leave `next start` behind,
# and the next run on that port then fails at once. Usage: ci-free-port.sh 3100
set -euo pipefail
port="${1:?port}"

listening() { (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; }

for attempt in $(seq 1 30); do
  listening || { echo "Port $port is free."; exit 0; }
  if [ "$attempt" -eq 1 ]; then
    echo "Port $port is in use: stopping what listens on it."
    if command -v fuser >/dev/null; then fuser -k -TERM -n tcp "$port" || true
    elif command -v lsof >/dev/null; then lsof -ti "tcp:$port" | xargs -r kill || true
    fi
  elif [ "$attempt" -eq 10 ]; then
    if command -v fuser >/dev/null; then fuser -k -KILL -n tcp "$port" || true
    elif command -v lsof >/dev/null; then lsof -ti "tcp:$port" | xargs -r kill -9 || true
    fi
  fi
  sleep 1
done
echo "Port $port is still in use after 30 s." >&2
exit 1
