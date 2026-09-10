# luma-wall

Projector wall for the Grok Bot Meetup Kuala Lumpur. Arrivals checked in on Luma appear by first name as animated Grok Bots, and each attendee email gets one credit code.

```sh
bun install
bun run dev
```

`apps/wall` is the Next.js app. `packages/*` hold the shared config and, as they land, the check-in domain, the ledger, the Luma and mail adapters, and the design system. `docs/operating-the-wall.md` covers setup, credits and verification.
