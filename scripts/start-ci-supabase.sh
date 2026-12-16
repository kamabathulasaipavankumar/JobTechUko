#!/usr/bin/env bash
# Disposable GitHub-hosted Linux runners only. Both db and e2e use this stack.
set -euo pipefail
if [[ ${GITHUB_ACTIONS:-} != true || ${CI_RUNNER_ENVIRONMENT:-} != github-hosted ]]; then
  echo "This script requires a GitHub-hosted runner." >&2
  exit 1
fi

# Image pulls can allocate an outbound TCP source port before Docker binds
# Postgres (54322) or Kong (54321). Preserve the runner's other reservations.
key=net.ipv4.ip_local_reserved_ports
reserved=$(sysctl -n "$key")
sudo sysctl -q -w "$key=${reserved:+$reserved,}54321-54322"

diagnose_ports() {
  echo "Supabase host sockets, including outgoing connections and TIME_WAIT"
  sudo ss -tanp '( sport = :54321 or sport = :54322 )' || true
  docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' || true
}

# Connections established before the reservation can still be draining.
# Never terminate unrelated listeners or start a second stack.
pnpm exec supabase stop --no-backup || true
deadline=$((SECONDS + 65))
while [[ -n $(ss -Htan '( sport = :54321 or sport = :54322 )') ]]; do
  diagnose_ports
  if [[ -n $(ss -Hltn '( sport = :54321 or sport = :54322 )') ]] || (( SECONDS >= deadline )); then
    echo "::error::A Supabase host port is already occupied."
    exit 1
  fi
  sleep 5
done

# Local GoTrue rate limits for the browser tests are in supabase/config.jsonc.
pnpm exec supabase start -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,realtime,storage-api,postgres-meta || {
  status=$?
  diagnose_ports
  docker logs --tail 200 supabase_db_Resumora 2>&1 || true
  exit "$status"
}
