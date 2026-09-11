# Workspace layout, 12 September 2026

The wall is a bun and Turborepo workspace. One Next.js app composes six packages. Each package hides one kind of work behind a small interface, and nothing reads the environment, the filesystem or the network except the app and the two adapters built for it.

## Packages

| Package | Primitive it owns | Interface | Hides |
| --- | --- | --- | --- |
| `@repo/checkin` | `Board`: who arrived, which code each email holds, what was sent, what the provider said | `board`, `luma`, `credits`, `snapshot`, `signature` | check-in rules, code assignment, Luma payload parsing, roster reconciliation, the audit fold, the CSV report, the wall snapshot, HMAC verification |
| `@repo/ledger` | `Ledger`: the board plus the Luma connection and leases | `openLedger(store, path)` and the `JsonStore` port | compare-and-set writes with retry, the sync lease, roster saves, heartbeats, token refresh; a Blob adapter and an in-memory adapter |
| `@repo/luma` | `LumaConnection` and `LumaReader` | `openLuma({ connection, eventId, saveTokens, signal })` | the MCP client, OAuth provider wiring, cursor pagination, response schemas |
| `@repo/mail` | `Mailer` | `smtpMailer`, `gmailTransport` | nodemailer, TLS and timeout settings, idempotent message ids |
| `@repo/design-system` | `Persona`, `Scene`, `Actor`, `Gaze` | `Stage`, `Counter`, `Welcome`, `scenes`, `persona`, `styles/board.css` | the body and eye catalogue and its generator, face projection, blink and glance timers, compositions |
| `@repo/typescript-config`, `@repo/next-config` | none | shared config | the same files faw.dev and mf2 use |

`apps/wall` keeps the routes, the login and session, `server/ledger.ts` (which store and namespace), `server/luma/` (connect and sync), `server/credits/` (delivery, audit, provider, mailer), `server/board/` (snapshot and stream), `server/auth/`, the Board orchestrator with its arrivals queue, the HUD styles, and the operator scripts.

## Decisions

- Behaviour was kept. Every commit from the email feature onward moved code, renamed files to kebab-case, hoisted regexes, dropped needless `async`, and added lint suppressions with reasons. Wire and stored shapes did not change.
- The legacy local file ledger, its poll and sync paths, and the duplicate Luma guest reader were deleted before the split; nothing called them.
- `BoardState` became `Board`. One zod schema in `@repo/checkin/board` describes it; the ledger embeds that schema instead of carrying a copy.
- The pre-commit hook runs ultracite over the whole tree, so every commit leaves the tree lint-clean.
- Not done: a single `env.ts`. The environment readers already sit in `apps/wall/server/config.ts`, `ledger.ts`, `mailer.ts` and `session.ts` as thin functions, and folding them into one file would not remove a fact from any call site.
- Not done: Vercel. `apps/wall/vercel.json` carries the region and the bun install command, and the project must set its Root Directory to `apps/wall` before the next deploy. `vercel-optimize` needs a linked project with production metrics and stops without them.

## Checks

`bun run check`, `bun run typecheck`, `bun run test` (74 tests across five workspaces) and `bun run build` pass at every commit. `bun run doctor` leaves advisory warnings only: an intentional autofocus on the login form, a react-email default export beside a helper, and three script-level micro-optimisations.
