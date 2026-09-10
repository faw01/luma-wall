# Credit stub

`assignUnusedCode(email)` is the only credit interface. It returns a code, `alreadySent`, or `noneAvailable`. Mail goes out only when `RESEND_API_KEY` and `CREDIT_EMAIL_FROM` are set; otherwise the webhook response carries `email: "skipped"`.

## Sub-features

- `credit-assign` gives the next unused code to a new email.
- `credit-already` returns `alreadySent` for a repeat email.
- `credit-empty` returns `noneAvailable` when the pool is empty.

## How to get to it (user POV)

- A Luma check-in of a new guest triggers the stub on the server.
- Operators load codes with `CREDIT_CODES` or `data/codes.csv`. Faw still needs that codes CSV.

## Driving it with curl and npm test

Preconditions:

- Isolated instance with `CREDIT_CODES=GB-001`.
- Empty ledger.

- **Unit path.** Run `npx vitest run src/domain/credits.test.ts src/domain/ingest.test.ts`. All tests pass.
- **HTTP path.** POST a signed check-in for `faw@example.com`. Response `credit` is `code`.
- **Repeat email.** POST a new guest id with the same email, or replay the same guest. Replay must not assign a second code. A second guest with the same email gets `alreadySent` if you add that case later; today the guest id is the check-in key and the email is the credit key.
- **Empty pool.** Restart with `CREDIT_CODES` unset and no `data/codes.csv`. POST a new guest. `credit` is `noneAvailable`. The board still increments.
- **Proof.** Keep the vitest output and the webhook JSON that shows `credit`.

## Gotchas

- Do not treat a passing UI demo as proof that a code was assigned. Demo mode never touches the credit pool.
- There is no Grok Bot minting API to call. Never point a verification instance at a real Resend key; leave the mail variables unset so `email` stays `skipped`.
