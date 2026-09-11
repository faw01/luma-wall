---
name: verify-checkin-board
description: Drive the Grok Bot KL wall and its hosted Luma path. Use when proving the projector page, the login gate, the live stream, the signed webhook refresh, or the credit pool.
---

# Verify the KL check-in wall

The app lives in `apps/wall`. Surfaces: `/login`, `/` (password session), `GET /api/board`, `GET /api/board/stream` (server-sent events), `POST /api/luma/sync`, `POST /api/webhooks/luma`. The ledger is a private Vercel Blob file selected by `BOARD_BLOB_PREFIX`. There is no demo mode.

## Launch

```bash
cd apps/wall && bun run dev
```

Ready when `http://127.0.0.1:47821/login` answers 200. Stop only the process you started; never `pkill node`.

For an isolated run, point `BOARD_BLOB_PREFIX` at a fresh namespace in a copy of `.env.local`, seed it with `bun run credits:import` (the importer refuses to overwrite an existing ledger), and start `bun run build` then `bun run start`.

## Doctor

```bash
.cursor/skills/verify-checkin-board/scripts/doctor.sh
```

Checks that `/login` answers, that `/` redirects to `/login`, that `/api/board` refuses without a session, and that `bun run test` is green from the repo root. Do not drive an instance that fails doctor.

## Drive

Web UI: open `/login`, enter the wall password, submit. Then on `/`:

- `main.board` is the stage; `.stage[data-scene]` names the composition and `?scene=<id>` pins one (ids in `packages/design-system/lib/scenes.ts`).
- `.count` holds the digits; `[role="status"]` holds the prompt line.
- `.welcome` appears for about four seconds per arrival with `.welcome-name`.
- `F` toggles fullscreen.

Live path: `GET /api/board/stream` with the session cookie emits `snapshot`, `heartbeat` and `connection` events. `POST /api/luma/sync` (same origin, session) forces a roster refresh.

Webhook: `POST /api/webhooks/luma` with `Webhook-Signature: t=<unix>,v1=<hex>` over the raw body, signed with `scripts/sign-webhook.mjs`. A valid signature answers `{ ok: true }` and schedules a refresh; a missing or wrong signature answers 401; with `LUMA_WEBHOOK_SECRET` unset it answers 503.

Credits: `bun run verify:blob`, `bun run luma:verify` and `bun run verify:email` in `apps/wall` exercise the pool, the Luma read and the mail path without touching production data. Never point a verification run at a real mail sender.

## Evidence

Write proof under `/tmp/checkin-verify-evidence/<run-id>/`: HTTP transcripts for each webhook POST, board snapshots before and after, screenshots of `/` after an arrival, and the test output. Drive the real page and the real routes; a scratch script calling internals is not a UI proof.

## Helpers

- `.cursor/skills/verify-checkin-board/scripts/doctor.sh`
- `.cursor/skills/verify-checkin-board/scripts/sign-webhook.mjs --secret whsec_… --body '<raw json>'`
