---
name: verify-checkin-board
description: Drive the Grok Bot KL door board and Luma webhook path. Use when proving the projector page, demo check-ins, signature verification, or guest idempotency.
---

# Verify the KL check-in board

The user-facing surface is a fullscreen web page at `/` plus two HTTP endpoints: `GET /api/board` and `POST /api/webhooks/luma`. Demo mode is client-only. Live mode reads the board snapshot.

## Launch

Default door process (already used for Preview):

```bash
npm run dev
```

Ready when `http://127.0.0.1:47821/api/board` returns JSON. Teardown that instance only if this run started it. Kill the tmux session or PID you created, never `pkill node`.

Isolated verification instance (preferred when the door process must stay up). Next.js allows only one `next dev` per checkout, so isolate with a production server:

```bash
npm run build
export VERIFY_PORT=47831
export BOARD_DATA_FILE="/tmp/checkin-verify-$RUN_ID/board.json"
export LUMA_WEBHOOK_SECRET=whsec_verify
export CREDIT_CODES=GB-001,GB-002
npx next start --port "$VERIFY_PORT" --hostname 127.0.0.1
```

Ready when `GET http://127.0.0.1:$VERIFY_PORT/api/board` returns `checkedIn`. Stop that PID on cleanup.

## Doctor

```bash
RUN_ID=manual .cursor/skills/verify-checkin-board/scripts/doctor.sh
```

The script checks that the target URL answers, that `/api/board` is JSON with `checkedIn` and `capacity`, and that `npm test` is green. If any check fails, do not drive the instance.

## Drive

Web UI: open `/` or `/?demo=1`. Stable handles:

- `main.board` with `data-mode="demo"` or `data-mode="live"`
- `[aria-label="Check-in count"]` for `000/100`
- `[role="status"]` for the prompt line
- `[aria-label="Keyboard shortcuts"]` after `?`

Key: `F` fullscreen. Demo controls have been removed. `?scene=<id>` selects the opening composition; the slideshow continues every 14 seconds.

Webhooks: `POST /api/webhooks/luma` with header `Webhook-Signature: t=<unix>,v1=<hex>` over the raw body. Sign with `.cursor/skills/verify-checkin-board/scripts/sign-webhook.mjs`.

```bash
BODY='{"type":"guest.updated","data":{"id":"gst-faw","user_email":"faw@example.com","user_first_name":"faw","event_tickets":[{"id":"tkt-1","checked_in_at":"2026-09-03T12:00:00.000Z"}]}}'
SIG="$(node .cursor/skills/verify-checkin-board/scripts/sign-webhook.mjs --secret "$LUMA_WEBHOOK_SECRET" --body "$BODY")"
curl -sS -D - -H "Webhook-Signature: $SIG" -H "Content-Type: application/json" --data "$BODY" "$BASE/api/webhooks/luma"
```

## Evidence

Write proof under `/tmp/checkin-verify-evidence/<run-id>/`. Keep:

- the HTTP request and response for each webhook POST
- `GET /api/board` before and after
- a screenshot of `/` and of `/?demo=1` after a guest appears
- `npm test` output for the idempotency suite

Proof standards:

- Drive the real page and the real webhook route. Do not call `ingestWebhook` from a scratch script and call that a UI proof.
- Capture the action and the resulting count/prompt, not only the last screenshot.
- Duplicate POSTs must keep `checkedIn` unchanged and return `result: "duplicate"`.
- A missing or wrong signature must be `401` and must not increment the board.

## Cleanup

Stop only the isolated `next dev` this run started. Leave `/tmp/checkin-verify-evidence/` in place. Delete `/tmp/checkin-verify-$RUN_ID/` data dirs if you created them.

## Helpers

- `.cursor/skills/verify-checkin-board/scripts/doctor.sh`
- `.cursor/skills/verify-checkin-board/scripts/sign-webhook.mjs --secret whsec_… --body '<raw json>'`

Feature recipes live in `features/`.
