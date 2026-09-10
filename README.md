# Grok Bot KL check-in board

Fullscreen door display for the [Grok Bot Meetup Kuala Lumpur](https://lu.ma/grok-bot). Host: Faw Ali. Timezone: Asia/Kuala_Lumpur. Capacity defaults to 100.

The page is a terminal-style board: official Grok Bot cover variants on a character grid, a `CHECK-INS 000/100` counter, and a prompt that updates when someone checks in.

The background is a screensaver. It holds each of the eleven Luma cover variants for about five seconds (white peek, huddle, giant eyes, blue mound, orange cloud, teal from the top, yellow cube, pink triangle, scatter, graduation cap, 2×2 grid), then morphs to the next with the wall’s `easeOutBack` (~1.3s) and loops. Solo covers also idle-morph through the eight official silhouettes (`circle`, `egg`, `squircle`, `pill`, `triangle`, `hexagon`, `cloud`, `drop`). Bodies are radial profiles from the wall SDFs (`polarRadius` ray-march), with black capsule eye holes, rasterized onto a green `i` field with the ` .:-=+*#%@` ramp. A real check-in flashes a centered welcome bot, then the cycle continues. Demo check-ins do the same.

Geometry is taken from two public references (read, not vendored):

- [bchewy/grokbot-wall](https://github.com/bchewy/grokbot-wall) — Singapore meetup ASCII wall. `STYLES` + SDF + `polarRadius` + brand hex (`#FFFFFF` `#7B4B2A` `#E4232F` `#FF5A00` `#FFA100` `#00A65A` `#00A88E` `#0B72E1` `#8A4CF0` `#E5218C` `#6E6E6E`).
- [b-nnett/grok-bot-0.18-reconstructed](https://github.com/b-nnett/grok-bot-0.18-reconstructed) — shipped macOS 0.18 persona mark. `SHIPPED_SHAPES` map 1:1 onto the wall ids (`blob↔circle`, `pebble↔egg`, `tablet↔pill`, `wedge↔triangle`, `hex↔hexagon`, `teardrop↔drop`).

## Demo mode

Demo mode does not need Luma. It plays a local check-in sequence on the laptop.

```bash
npm install
npm test
npm run dev
```

Open [http://127.0.0.1:47821/?demo=1](http://127.0.0.1:47821/?demo=1).

| Key | Action |
| --- | --- |
| `D` | Toggle demo and live |
| `Space` | Next demo guest |
| `R` | Reset demo |
| `F` | Fullscreen |
| `?` | Shortcuts |

The first demo name is `faw`, so the prompt becomes `> faw just checked in`.

## Live mode

Live mode polls `GET /api/board` once a second. Check-ins arrive from Luma `guest.updated` webhooks (Luma Plus).

1. Deploy this app, or run it on the door laptop and expose `/api/webhooks/luma` with a tunnel.
2. In Luma, open the calendar → **Settings → Developer → Webhooks**.
3. Create a webhook pointed at `https://<your-host>/api/webhooks/luma`.
4. Subscribe to `guest.updated`.
5. Copy the `whsec_…` secret into `LUMA_WEBHOOK_SECRET`.

When a ticket's `checked_in_at` is set, the board increments and shows the guest's first name. The same guest is counted once. Duplicate Luma deliveries return `200` with `result: "duplicate"`.

Luma's MCP at `https://mcp.luma.com` is read-only. It cannot send mail or edit guests. If webhooks are not connected yet and you set `LUMA_API_KEY` plus `LUMA_EVENT_ID`, `POST /api/luma/sync` can pull already-checked-in guests.

## Credit emails

Credit send is a stub. The only interface is:

```ts
assignUnusedCode(email) → { kind: "code", code } | { kind: "alreadySent" } | { kind: "noneAvailable" }
```

There is no Grok Bot credit-minting API in this repo. Codes come from `CREDIT_CODES` or `data/codes.csv` (see `data/codes.csv.example`). Faw still needs a codes CSV from Cursor before anyone can receive a real credit. Until that file exists, the stub records `noneAvailable` and does not send mail.

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `LUMA_WEBHOOK_SECRET` | Live webhooks | HMAC key for the `Webhook-Signature` header (`t=,v1=`). |
| `LUMA_API_KEY` | Optional poll | Read-only Luma API. |
| `LUMA_EVENT_ID` | Optional poll | Event id for the guest list. |
| `CREDIT_CODES` | Optional | Unused credit codes, comma or newline separated. |
| `EVENT_CAPACITY` | Optional | Defaults to `100`. |
| `BOARD_DATA_FILE` | Optional | JSON ledger. Defaults to `data/board.json`. |

Do not put secrets in the client. The board only reads `/api/board`.

The door laptop can run `npm run dev` or `npm run start` after `npm run build`. Vercel works for the webhook URL once Origin is connected. The JSON ledger is process-local, so prefer one long-running Node process at the door if you need the count to survive the night.
