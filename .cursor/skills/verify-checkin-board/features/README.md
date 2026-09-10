# Check-in board verification map

Read this index, then the feature file for the path you are proving.

## Baseline preconditions

- `npm test` is green.
- An isolated app is running with `BOARD_DATA_FILE` under `/tmp/checkin-verify-$RUN_ID` and `LUMA_WEBHOOK_SECRET=whsec_verify`.
- `doctor.sh` has passed against that instance.
- Do not write into the door laptop's `data/board.json` unless the run is explicitly using the Preview process.

## Driving conventions

- Board: keyboard and URL only. Prefer `/?demo=1` for the projector path.
- Live updates: `POST /api/webhooks/luma`, then `GET /api/board` or a reload of `/`.
- Sign every live POST with `scripts/sign-webhook.mjs`.
- Restore an empty ledger between mutating recipes (`reset` the isolated data file or restart with a fresh `BOARD_DATA_FILE`).

## Features

- [Door board](./door-board.md) covers waiting state, demo check-ins, and keyboard help.
- [Webhook idempotency](./webhook-idempotency.md) covers signed `guest.updated` deliveries and duplicates.
- [Credit stub](./credit-stub.md) covers `assignUnusedCode` and the no-CSV case.
