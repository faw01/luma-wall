import { hasSession } from "@/server/auth/session";
import { hostedSnapshot } from "@/server/board/snapshot";
export const runtime = "nodejs";
export async function GET() {
  if (!(await hasSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return Response.json(await hostedSnapshot(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(
      { error: "The live wall is temporarily unavailable." },
      { status: 503 }
    );
  }
}
