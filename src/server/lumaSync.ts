import { lumaEventId } from "./config";
import { ingestPayload } from "./store";
import { saveJson } from "./files";

export async function syncLumaGuests(input: unknown) {
  if (typeof input !== "object" || input === null || !("eventId" in input) || input.eventId !== lumaEventId() || !("guests" in input) || !Array.isArray(input.guests)) {
    throw new Error("The Luma snapshot does not match the configured event.");
  }
  const guests = input.guests.map((row: unknown) => {
    if (typeof row !== "object" || row === null || !("id" in row) || typeof row.id !== "string" || !row.id.trim() || !("name" in row) || typeof row.name !== "string" || !("email" in row) || typeof row.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) || !("checkedInAt" in row) || (row.checkedInAt !== null && (typeof row.checkedInAt !== "string" || !Number.isFinite(Date.parse(row.checkedInAt))))) throw new Error("Luma returned an invalid guest.");
    return { id: row.id, name: row.name.trim(), email: row.email.trim().toLowerCase(), checkedInAt: row.checkedInAt };
  });
  saveJson(process.env.LUMA_GUESTS_FILE ?? "data/luma-guests.json", guests);
  let applied = 0;
  for (const guest of guests.filter((entry) => entry.checkedInAt).sort((a, b) => Date.parse(a.checkedInAt ?? "") - Date.parse(b.checkedInAt ?? ""))) {
    const result = await ingestPayload({ type: "guest.updated", data: {
      id: guest.id, user_name: guest.name, user_email: guest.email,
      event_tickets: [{ checked_in_at: guest.checkedInAt }],
    } }, { sendEmail: false });
    if (result.effect.kind === "checkedIn") applied++;
  }
  saveJson(process.env.LUMA_SYNC_STATUS_FILE ?? "data/luma-sync.json", { at: Date.now(), guests: guests.length });
  return { guests: guests.length, applied };
}
