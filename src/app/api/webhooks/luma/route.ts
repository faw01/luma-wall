import { ingestPayload } from "@/server/store";
import { lumaWebhookSecret } from "@/server/config";
import { verifyLumaSignature } from "@/domain/signature";

export async function POST(request: Request) {
  const secret = lumaWebhookSecret();
  if (!secret) {
    return Response.json(
      { ok: false, error: "LUMA_WEBHOOK_SECRET is not configured" },
      { status: 503 },
    );
  }

  const body = await request.text();
  const header = request.headers.get("webhook-signature");
  const valid = verifyLumaSignature({
    secret,
    header,
    body,
    nowMs: Date.now(),
  });
  if (!valid) {
    return Response.json({ ok: false, error: "invalid signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ ok: true, result: "ignored" });
  }

  const { effect, credit } = ingestPayload(payload);
  return Response.json({
    ok: true,
    result: effect.kind,
    credit: credit?.kind ?? null,
  });
}
