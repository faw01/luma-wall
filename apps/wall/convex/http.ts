// Luma's `guest.updated` webhook, moved off /api/webhooks/luma in Next.js.
//
// Same wire contract as the route it replaces, so the only change in the Luma
// dashboard is the host: point it at
//   https://<deployment>.convex.site/api/webhooks/luma
// (the .convex.site domain, not .convex.cloud).
//
// One behavioural change, deliberate. The old route ignored the payload
// entirely and used the delivery purely as a trigger: it ran a full Luma MCP
// sync and then a mail batch inside `after()`. Here the payload is parsed and
// the guest is checked in directly, which puts the arrival on the wall without
// a round trip to Luma — and then, at most once a minute, a full poll is
// scheduled anyway to pick up anything the payload could not tell us
// (undone check-ins for other guests, deliveries that never arrived).
import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env, httpAction } from "./_generated/server";
import { parseLumaWebhook } from "./lib/guests";
import { verifyLumaSignature } from "./lib/signature";

const MAX_BODY_CHARS = 100_000;
/** The value shipped in .env.example; treated as "not configured". */
const PLACEHOLDER_SECRET = "whsec_replace_me";

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status,
  });
}

const receiveLumaWebhook = httpAction(async (ctx, request) => {
  const secret = env.LUMA_WEBHOOK_SECRET;
  if (!secret || secret === PLACEHOLDER_SECRET) {
    return json({ error: "Webhook disabled" }, 503);
  }

  // The raw text, before any parsing — the HMAC covers the exact bytes Luma
  // signed, so re-serializing a parsed object would not verify.
  const body = await request.text();
  if (body.length > MAX_BODY_CHARS) {
    return new Response(null, { status: 413 });
  }

  const verified = await verifyLumaSignature({
    body,
    header: request.headers.get("webhook-signature"),
    nowMs: Date.now(),
    secret,
  });
  if (!verified) {
    return new Response(null, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body) as unknown;
  } catch {
    return json({ error: "Malformed JSON body" }, 400);
  }

  // parseLumaWebhook narrows every field it reads and returns "ignored" for
  // anything that is not a well-formed guest.updated.
  const parsed = parseLumaWebhook(payload);
  if (parsed.kind === "guest") {
    const result = await ctx.runMutation(internal.checkins.ingestGuest, {
      guest: parsed.guest,
    });
    console.log(`luma webhook: ${result.effect} credit=${result.credit}`);
  } else {
    console.log(`luma webhook: ignored (${parsed.reason})`);
  }

  // Self-healing sweep, debounced to at most one poll a minute across all
  // deliveries. Scheduled rather than awaited so the webhook answers Luma fast.
  if (await ctx.runMutation(internal.checkins.claimReconcile, {})) {
    await ctx.scheduler.runAfter(0, internal.luma.poll, {});
  }

  return json({ ok: true }, 200);
});

const http = httpRouter();

http.route({
  handler: receiveLumaWebhook,
  method: "POST",
  path: "/api/webhooks/luma",
});

export default http;
