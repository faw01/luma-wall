# Luma and credit delivery without a custom domain

Researched 2026-09-11 using GitHub CLI, project source/READMEs, Context7, and official service documentation. These findings do not establish that an integration works on Faw's account. Nothing was installed, sent, subscribed to, or connected during this research.

## Recommendation

Keep the existing Luma event. Before paying for Plus, test its official free MCP connection for the guest and ticket fields needed by the wall. Keep an imported guest CSV and a local door check-in screen as the fallback.

For credits, give each verified attendee an individual redemption QR on a staff screen or printed card. The existing credit CSV already contains each redemption URL, so this needs neither a new domain nor a public claim website. Email can provide a receipt through an existing mailbox if its provider supports automated sending.

This QR and local check-in flow is a proposal; it is not implemented in the wall yet. The existing app currently receives signed Luma webhooks and sends through Resend.

## Luma: what is free

Luma's free plan includes normal guest check-in, CSV import/export, and event blasts. Its official MCP server at `https://mcp.luma.com` also works without Plus. MCP is read-only and can list guests on managed events, search by name/email, and inspect a guest's registration and tickets. It uses OAuth sign-in rather than a paid API key. [Pricing](https://luma.com/pricing), [official MCP documentation](https://help.luma.com/p/mcp)

The normal REST API, webhooks, and Zapier integration require Plus. Therefore the current webhook implementation cannot be activated through a free REST API wrapper. [Integration requirements](https://help.luma.com/p/integrations), [webhook requirements](https://help.luma.com/p/webhooks)

The official MCP docs do not establish a supported continuous polling interval or show the exact check-in timestamp schema. Before using it for the live wall, verify that an authenticated read returns guest ID, email, first name, and actual ticket check-in timestamps, then check pagination and refresh behavior. An approved RSVP is not proof of attendance. MCP cannot mark a guest checked in; the host would still do that in Luma. A polling implementation would read those changes afterward.

CSV is the confirmed free fallback. Export through Manage Event, Guests, Download CSV. It includes names, emails, approval status, check-in status, and QR URLs. A fresh export is a snapshot, not a live connection. An imported local roster can drive our own door dashboard, but a local check-in does not automatically update Luma. [Export documentation](https://help.luma.com/p/download-guest-csv)

Do not assume the QR on an emailed Luma ticket can be matched directly to the exported QR. Emailed tickets use guest keys; the CSV uses ticket keys. Luma documents their different formats and a paid API lookup for resolving them. A free local roster should start with staff name/email lookup or its own issued badges. [External check-in integration](https://help.luma.com/p/external-check-in-integration)

## GitHub projects checked

| Project | What it changes | Relevance here |
| --- | --- | --- |
| [DEVxNetwork/luma-mcp](https://github.com/DEVxNetwork/luma-mcp) | Community MCP wrapper over the public API | README explicitly requires active Luma Plus. It is different from Luma's free official MCP server. |
| [Elnora-AI/elnora-luma](https://github.com/Elnora-AI/elnora-luma) | Public API CLI and agent plugin | Also explicitly requires Plus. Its extra session-based admin commands do not establish a free live check-in replacement. |
| [HiEventsDev/Hi.Events](https://github.com/HiEventsDev/Hi.Events) | A complete self-hosted event platform with QR check-in | A possible future replacement, but migrating an existing event and operating another platform is more work than adapting this wall. |
| [nodemailer/nodemailer](https://github.com/nodemailer/nodemailer) | Open-source Node.js email transport | Smallest change for sending through an existing Gmail/SMTP account. The mailbox provider still delivers the email. |
| [knadh/listmonk](https://github.com/knadh/listmonk) | Self-hosted mailing application | Still needs SMTP and adds another application/database. |
| [postalserver/postal](https://github.com/postalserver/postal) | Self-hosted email delivery server | Requires server, DNS and deliverability operations, so it does not solve the no-domain constraint. |

The `startberlin/luma-checkin` repository was also found. Its README is the generic Turborepo starter. Source-tree inspection succeeded, but subsequent source reads timed out; it was not established as a working free alternative.

## Email without buying a domain

### Existing Gmail plus Nodemailer

An existing `@gmail.com` address can send through Nodemailer using OAuth or an app password. An app password requires 2-Step Verification and is unavailable for some account configurations. Gmail normally sends as the authenticated mailbox. [Nodemailer Gmail guide](https://nodemailer.com/guides/using-gmail), [Google app-password requirements](https://support.google.com/accounts/answer/185833?hl=en)

Google's general personal-account limit is 500 emails per day, but this is not a promise that 300 automated sends will succeed. Security blocks, invalid recipients and other account activity can reduce practical capacity. Nodemailer discourages Gmail as production mail infrastructure. Use it as a supervised, modest-volume option with QR delivery available if mail fails. [Google limits](https://support.google.com/mail/answer/22839), [Nodemailer caveats](https://nodemailer.com/guides/using-gmail)

### Brevo as a hosted stopgap

Brevo documents support for a free-email sender through a provider-domain rewrite. For transactional messages, its example rewrites a Gmail address to an address under `t-sender-sib.com`. Brevo calls this temporary and recommends a custom domain long-term. Sender verification and transactional account activation are still required. [Sender rewrite](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders), [sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)

Its free plan includes 300 sends per day. Sending all 300 codes would leave no headroom for test messages. This is a hosted alternative, not an open-source mail service, and has not been tested in this account. [Brevo plans](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans)

### Why not run our own mail server

Postal needs DNS records, server hosting and outbound mail connectivity; reputation and reverse DNS affect delivery. listmonk still needs a configured SMTP provider. Neither makes this one event simpler than connecting the existing wall to a mailbox. [Postal prerequisites](https://docs.postalserver.io/getting-started/prerequisites/), [Postal DNS](https://docs.postalserver.io/getting-started/dns-configuration/), [listmonk configuration](https://listmonk.app/docs/configuration/)

## Proposed attendee experience

1. Staff verify the attendee and record their check-in.
2. The public wall shows their bot and first name.
3. The desk screen shows that attendee's individual redemption QR and a copyable code.
4. The guest scans it and opens the existing redemption page immediately.
5. An optional email receipt contains the same assigned code and link.

The ledger must keep one assignment per eligible attendee and return the same code on a retry. Assignment should persist before delivery. A mail failure must not delay check-in or issue another credit. The public wall should not expose usable credit codes.

Luma's built-in blasts can send general instructions to checked-in guests under the host's Luma sender identity, without a custom domain. The documentation does not establish per-recipient insertion of arbitrary CSV credit codes, so blasts should not be treated as a substitute for individual code delivery. [Luma blasts](https://help.luma.com/p/sending-or-scheduling-event-blasts)

The next technical decision is whether the free MCP passes a real-account check-in read test. If it does, keep normal Luma check-in and feed the wall by polling. If it does not, the local imported roster can drive the wall and credit handoff independently, with the Luma attendance record handled separately.
