#!/usr/bin/env bash
# Checks every requirement in SPEC.md against a fresh, throwaway copy of the app.
# Your running copy and its results are left alone. Needs Docker and Node 20 or later.
set -euo pipefail
cd "$(dirname "$0")"

export COMPOSE_PROJECT=markr-verify FRONTEND_PORT=3001 BACKEND_PORT=4568
export WEB_URL="http://localhost:$FRONTEND_PORT" API_URL="http://localhost:$BACKEND_PORT"
compose() { docker compose -p "$COMPOSE_PROJECT" "$@"; }
cleanup() { compose down --volumes --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT

cleanup
echo "Starting a fresh copy…"
compose up -d --build --wait

cd tests
npm ci --no-audit --no-fund --silent
npx playwright install chromium
result=0
npx playwright test "$@" || result=$?
# A filtered run can't speak for every requirement, so it leaves the report alone.
if [ $# -eq 0 ]; then node report.mjs || result=1; fi
exit "$result"
