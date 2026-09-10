#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
BASE="${VERIFY_BASE:-http://127.0.0.1:47821}"

cd "$ROOT"

if ! curl -fsS "$BASE/api/board" | grep -q '"checkedIn"'; then
  echo "doctor: $BASE/api/board is not a board snapshot" >&2
  exit 1
fi

if ! curl -fsS "$BASE/api/board" | grep -q '"capacity"'; then
  echo "doctor: board snapshot is missing capacity" >&2
  exit 1
fi

npm test

echo "doctor: ok $BASE"
