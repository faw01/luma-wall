# Operating the wall

How the hosted Grok Bot KL wall runs on Vercel, what the operator commands do, and how to verify them. Commands run inside `apps/wall`.

A projector wall for the Grok Bot Meetup Kuala Lumpur. Staff scan tickets in Luma. Confirmed arrivals appear by first name with animated Grok Bots. Each new attendee email receives one credit assignment.

The deployed app uses Next.js App Router, Vercel Functions in Singapore, and a private Vercel Blob store. No marketplace database or separate polling process is required. Demo mode and the private desk have been removed.

## Using the wall

Open the production URL, enter the wall password, and press Continue. Press F for fullscreen. The signed HttpOnly session lasts seven days. Keep the projector browser open and online during the event.

While the wall is open, an authenticated server-sent event stream checks Luma's attendance counts about once per second through its read-only MCP service. A changed count triggers a complete guest refresh, at most once every three seconds. The server also refreshes every 15 seconds to catch changes that leave the total unchanged. Network time adds to these intervals. Updates travel directly to the wall, and the stream reconnects automatically.

Undoing a check-in removes that attendee from the count and welcome queue. Checking in again reuses their original credit. Names already present at page load are not replayed; new arrivals are queued so a batch does not skip anyone. One stream owns the Luma connection; additional screens follow the private ledger every three seconds. Failed reads preserve the previous attendance, show a connection warning, and back off for one minute.

The event is `evt-WQtQBIdvUcFBmbF`, with capacity 200. The verified roster contained 211 approved guests and zero check-ins on September 11, 2026. Registration alone never assigns a code.

## Private storage and access

`production/ledger.json` holds the credit pool, check-ins, delivery records, Luma OAuth credentials, and sync lease. The imported CSV is stored privately at `production/source/credits.csv`. There is no public upload or download endpoint for these files.

All ledger reads bypass the Blob CDN cache. Identity encoding preserves a strong ETag; conditional writes reject stale versions and retry against current data. A lease prevents overlapping Luma polls. Credit assignment is saved atomically before sending mail. Preview deployments do not receive the production Blob credentials.

The page and board API both verify the session on the server. The refresh route also checks the request origin and accepts no guest payload. Signed webhooks are only refresh signals; attendee details always come from the configured Luma event. No client can choose a recipient or credit code. Login attempts have a persisted limit, and credentials are never sent to the browser.

Vercel deployment protection is separate from the wall password. Check the project's protection setting when selecting the production URL.

## Email

The sender is Grok Bot Meetup Kuala Lumpur <grokbotmeetup@gmail.com>. Gmail authentication and delivery to the owner's inbox have been verified. Unsent assignments remain in the private ledger while attendee delivery is off.

Attendee delivery also requires `CREDIT_EMAIL_ENABLED=true`. Leave it false or unset while connecting and testing a sender. Credentials alone do not start sending to attendees.

Configure `GMAIL_USER` and `GMAIL_APP_PASSWORD` in the Vercel production environment. The app sends through Gmail at `smtp.gmail.com:465` over TLS and uses the event name as the sender name. Gmail requires an app password and two-step verification. Redeploy after changing production variables.

While the wall is open, pending assignments are sent in bounded batches alongside live updates. The explicit refresh route also supports sending through Next.js `after()`. Every attempt is claimed in Blob first. Successful deliveries are never sent again. Failed or interrupted attempts remain for operator review because SMTP cannot guarantee exactly-once delivery. Do not reset the ledger to retry email. Verify the sender with a message to your own address before enabling attendee delivery.

## Setup and maintenance

The initial 300-code pool was imported with `bun run credits:import`. It reads the private one-column `data/codes.csv` and `data/luma-oauth.json`. The importer refuses to overwrite an existing production ledger.

To reconnect a revoked Luma account, close the wall, run `bun run luma:connect`, complete the local OAuth flow, then run `bun run luma:publish-connection`. The update preserves credits and arrivals. Reopen the wall afterwards. The hosted SDK refreshes the saved OAuth tokens automatically during normal operation.

Export the full code inventory and its saved statuses, including assignments whose check-ins were undone, to a new private file with:

```sh
bun run credits:export -- /absolute/private/path/credit-assignments.csv
```

Run a fresh redemption audit before distribution or at the end of the event with:

```sh
bun run credits:check -- /absolute/private/path/credit-status-final.csv
```

This operator command checks the imported codes against the provider's validation-only endpoint, saves the observations privately, and exports one row per code. It never calls a redemption endpoint, sends emails, or changes assignments. No background redemption polling is enabled.

The CSV separates `checked_in`, `assignment_status`, `email_status`, and `code_status`. Filter assigned rows with `code_status=available` to find codes that remain unclaimed; add `checked_in=yes` to restrict this to current attendees. `redeemed` means the provider says that code was used. It cannot prove which account redeemed it or whether the resulting credit balance was spent. `first_observed_redeemed_at` is the first time our checker noticed redemption, not the provider's transaction time.

Unknown responses and failed checks retain the last confirmed status and populate `last_check_error`. Review that column and `status_confirmed_at` before treating a report as current. An invalid or expired code is `unavailable`, never inferred to be redeemed. The validation endpoint has no published API contract, so unexpected responses stay unknown. Concurrent audits share a lease, use bounded batches, and back off on rate limiting. New observations merge with the latest attendance and email records using conditional Blob writes.

Keep `.env.local`, `data/`, exported CSVs, and access files private. `.gitignore` and `.vercelignore` exclude local data. Deployment uses environment variables and private Blob storage, not the laptop's filesystem.

## Development and verification

```sh
bun install
bun run test
bun run build
cd apps/wall && bun run dev
```

Use `.env.example` for the expected variables. A development namespace needs its own initialized ledger; do not seed production data into previews. The current operator checkout intentionally points at production for setup and verification.

`bun run verify:blob` tests a temporary private 300-code ledger with synthetic codes. Twelve concurrent duplicate deliveries must result in exactly six arrivals and six unique credit assignments. It also checks private access and deletes the temporary file. `bun run luma:verify` performs a real read and prints counts only; it does not send emails.

`bun run verify:email -- /absolute/private/test-directory` creates a disposable Ethereal inbox and a separate private test ledger. It injects an Ethereal transport only into the test and verifies that delivery stays disabled, then enables it only inside the test process. A synthetic check-in must send exactly one fake credit email, and undo/re-check-in must retain that credit and delivery receipt. The temporary ledger is deleted afterwards. Inbox credentials and the result are saved privately in the supplied directory. Ethereal captures messages; it does not deliver them to real inboxes.

The wall uses the Grok Bot silhouettes, eye contours, palette and blink timing from the installed application. Geist is loaded through `next/font` on both the wall and login. Trial Universal Sans files are excluded from deployment.

The wall uses only the eight confirmed sticker shapes. Large solo bots alternate with organic groups; the huddle sits close together, and portrait screens preserve the compositions without turning them into rows. Bots rest for 8–14 seconds between brief, subtle glances. Original eye contours and independent blinks remain. Colors vary within the production palette between slideshow loops. Reduced-motion preferences disable glances and blinking. A `?scene=<id>` link chooses the opening slide, then the slideshow continues every 14 seconds.

Reference work is documented in `docs/character-comparison-2026-09-11.md` and `docs/character-motion-2026-09-11.md`.
