#!/usr/bin/env bash
#
# Boot both the Python model server and the Next.js UI. One Ctrl-C kills both.
# Logs are interleaved and prefixed so it's clear which process said what.

set -euo pipefail

cd "$(dirname "$0")"

if [[ ! -d ".venv" ]]; then
  echo "error: .venv not found. Run: uv venv --python 3.12 && uv pip install -r requirements.txt" >&2
  exit 1
fi

if [[ ! -d "web/node_modules" ]]; then
  echo "error: web/node_modules not found. Run: cd web && pnpm install" >&2
  exit 1
fi

# Fully-offline posture: no telemetry, no external pings once the model is
# cached. server.py / clone.py set HF_HUB_OFFLINE themselves on cache hit.
export NEXT_TELEMETRY_DISABLED=1

# shellcheck disable=SC1091
source .venv/bin/activate

cleanup() {
  echo
  echo "[start.sh] shutting down…"
  jobs -p | xargs -r kill 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[start.sh] starting Python model server on :8765"
python server.py 2>&1 | sed -u 's/^/[py] /' &

echo "[start.sh] starting Next.js UI on :3939"
(cd web && pnpm dev 2>&1 | sed -u 's/^/[web] /') &

wait
