#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
BASE="${VERIFY_BASE:-http://127.0.0.1:47821}"

cd "$ROOT"

if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/login")" != "200" ]; then
  echo "doctor: $BASE/login did not answer 200" >&2
  exit 1
fi

if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")" != "307" ]; then
  echo "doctor: $BASE/ did not redirect to the login page" >&2
  exit 1
fi

if [ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/board")" != "401" ]; then
  echo "doctor: $BASE/api/board answered without a session" >&2
  exit 1
fi

bun run test

echo "doctor: ok $BASE"
