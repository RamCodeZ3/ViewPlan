#!/usr/bin/env bash
# Runs infra/docker-compose.yml with Docker when the daemon is reachable, otherwise with Podman.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT/infra/docker-compose.yml"
ENV_ARGS=()
if [[ -f "$ROOT/.env" ]]; then
  ENV_ARGS=(--env-file "$ROOT/.env")
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

compose() {
  if docker info >/dev/null 2>&1; then
    docker compose "${ENV_ARGS[@]}" -f "$COMPOSE_FILE" "$@"
  elif command -v podman >/dev/null 2>&1; then
    # podman compose delegates to docker-compose, which needs the Podman API socket.
    if command -v systemctl >/dev/null 2>&1; then
      systemctl --user start podman.socket 2>/dev/null || true
    fi
    podman compose "${ENV_ARGS[@]}" -f "$COMPOSE_FILE" "$@"
  else
    echo "Docker or Podman is required to run the infrastructure." >&2
    exit 1
  fi
}

wait_for_port() {
  local name=$1 port=$2
  for _ in $(seq 1 60); do
    if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "$name did not open port $port in 60s." >&2
  exit 1
}

case "${1:-up}" in
  up)
    compose up -d postgres redis minio
    wait_for_port Postgres "${POSTGRES_HOST_PORT:-5432}"
    wait_for_port Redis 6379
    wait_for_port MinIO 9000
    ;;
  down)
    compose down
    ;;
  *)
    compose "$@"
    ;;
esac
