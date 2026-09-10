import { lumaApiKey, lumaEventId } from "@/server/config";
import { pollCheckedInGuests } from "@/server/lumaPoll";
import { snapshot } from "@/server/store";

export async function POST() {
  const apiKey = lumaApiKey();
  const eventId = lumaEventId();
  if (!apiKey || !eventId) {
    return Response.json(
      { ok: false, error: "LUMA_API_KEY and LUMA_EVENT_ID are required" },
      { status: 404 },
    );
  }

  const { applied } = await pollCheckedInGuests({ apiKey, eventId });
  return Response.json({ ok: true, applied, board: snapshot() });
}
