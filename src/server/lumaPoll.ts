import { ingestPayload } from "./store";

type LumaGuestRow = {
  id?: string;
  user_email?: string;
  user_first_name?: string | null;
  user_name?: string | null;
  event_tickets?: Array<{ id?: string; checked_in_at?: string | null }>;
};

function asRows(payload: unknown): LumaGuestRow[] {
  if (typeof payload !== "object" || payload === null) {
    return [];
  }
  const record = payload as Record<string, unknown>;
  const entries = record["entries"] ?? record["guests"];
  return Array.isArray(entries) ? (entries as LumaGuestRow[]) : [];
}

export async function pollCheckedInGuests(args: {
  apiKey: string;
  eventId: string;
  fetchImpl?: typeof fetch;
}): Promise<{ applied: number }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const url = new URL("https://api.lu.ma/public/v1/event/get-guests");
  url.searchParams.set("event_api_id", args.eventId);
  url.searchParams.set("pagination_limit", "200");

  const response = await fetchImpl(url, {
    headers: { "x-luma-api-key": args.apiKey },
  });
  if (!response.ok) {
    throw new Error(`Luma guest poll failed (${response.status})`);
  }

  const rows = asRows(await response.json());
  let applied = 0;
  // Sequential on purpose: the ledger is a single in-memory state persisted per write.
  for (const row of rows) {
    const result = await ingestPayload({
      type: "guest.updated",
      data: row,
    });
    if (result.effect.kind === "checkedIn") {
      applied += 1;
    }
  }
  return { applied };
}
