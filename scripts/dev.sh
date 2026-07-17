#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

(
  cd "$ROOT/backend"
  # shellcheck disable=SC1091
  source .venv/bin/activate
  uvicorn main:app --host 0.0.0.0 --port 8000 --reload
) &
BACK_PID=$!

(
  cd "$ROOT/frontend"
  npm run dev -- --host 0.0.0.0 --port 5173
) &
FRONT_PID=$!

trap 'kill $BACK_PID $FRONT_PID 2>/dev/null || true' EXIT
echo "PreTTy backend :8000 · frontend :5173"
wait
