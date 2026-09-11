import { verifyLumaSignature } from "@repo/checkin/signature";
import { after } from "next/server";
import { deliverHostedCredits } from "@/server/credits/delivery";
import { syncHostedLuma } from "@/server/luma/sync";
export const runtime = "nodejs";
export const maxDuration = 180;
export async function POST(request: Request) {
  const secret = process.env.LUMA_WEBHOOK_SECRET;
  if (!secret || secret === "whsec_replace_me") {
    return Response.json({ error: "Webhook disabled" }, { status: 503 });
  }
  const body = await request.text();
  if (body.length > 100_000) {
    return new Response(null, { status: 413 });
  }
  if (
    !verifyLumaSignature({
      body,
      header: request.headers.get("webhook-signature"),
      nowMs: Date.now(),
      secret,
    })
  ) {
    return new Response(null, { status: 401 });
  }
  after(async () => {
    await syncHostedLuma();
    await deliverHostedCredits();
  });
  return Response.json({ ok: true });
}
