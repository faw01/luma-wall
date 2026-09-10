import { after } from "next/server";
import { syncHostedLuma } from "@/server/hosted-luma";
import { deliverHostedCredits } from "@/server/hosted-store";
import { hasSession, sameOrigin } from "@/server/session";
export const runtime = "nodejs";
export const maxDuration = 180;
export async function POST(request: Request) {
  if (!(await hasSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!sameOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const result = await syncHostedLuma();
    after(deliverHostedCredits);
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(
      {
        error:
          "Luma could not refresh. The last confirmed arrivals are still displayed.",
      },
      { status: 503 }
    );
  }
}
