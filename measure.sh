#!/usr/bin/env bash
# Measures speed with a large made-up dataset, in a throwaway copy of the app.
set -euo pipefail
cd "$(dirname "$0")"
export FRONTEND_PORT=3002 BACKEND_PORT=4569
export WEB_URL="http://localhost:$FRONTEND_PORT" API_URL="http://localhost:$BACKEND_PORT"
compose() { docker compose -p markr-measure "$@"; }
cleanup() { compose down --volumes --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
compose up -d --build --wait
cd tests
npm ci --no-audit --no-fund --silent
npx playwright install chromium
node load.mjs
