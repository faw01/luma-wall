# Webhook idempotency

A signed Luma `guest.updated` delivery with `checked_in_at` set counts the guest once. A second delivery of the same guest does not increment the board or assign a second credit.

## Sub-features

- `webhook-accept` returns `200` and `result: "checkedIn"` for a valid signature.
- `webhook-duplicate` returns `200` and `result: "duplicate"` for the same guest id.
- `webhook-bad-sig` returns `401` and leaves the count unchanged.

## How to get to it (user POV)

- Luma calendar Settings → Developer → Webhooks → `https://<host>/api/webhooks/luma`.
- A host can POST the same payload twice to simulate a Luma retry.

## Driving it with curl

Preconditions:

- Isolated instance with `LUMA_WEBHOOK_SECRET=whsec_verify` and `CREDIT_CODES=GB-001,GB-002`.
- Empty ledger. `GET /api/board` shows `checkedIn: 0`.

- **Sign.** `BODY` is a `guest.updated` payload for `gst-faw`. Run `node scripts/sign-webhook.mjs --secret whsec_verify --body "$BODY"`.
- **First delivery.** `POST /api/webhooks/luma` with `Webhook-Signature`. Status `200`, JSON `result` is `checkedIn`, `credit` is `code`.
- **Board update.** `GET /api/board`. `checkedIn` is `1`, `lastPrompt` is `faw just checked in`.
- **Retry.** POST the same signed body again. Status `200`, `result` is `duplicate`, `credit` is `null`. `GET /api/board` still has `checkedIn: 1`.
- **Bad signature.** POST with `Webhook-Signature: t=1,v1=deadbeef`. Status `401`. `checkedIn` stays `1`.
- **Proof.** Save the four HTTP transcripts and both board snapshots under `/tmp/checkin-verify-evidence/<run-id>/webhook/`.

## Gotchas

- Sign the raw body string. Re-serializing JSON changes the HMAC.
- The running Preview process has no `LUMA_WEBHOOK_SECRET` unless you set `.env.local`. Use an isolated instance for this recipe.
- A guest without any `checked_in_at` must return `ignored` and not increment.
