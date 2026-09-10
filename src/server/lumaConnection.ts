import "server-only";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { Ledger } from "./hostedSchema";
import { updateLedger } from "./hostedStore";
const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)));
const guestSchema = z.object({
  id: z.string().min(1), user_name: z.string(), user_email: z.string().email().or(z.literal("")).nullable().transform((value) => value ?? ""),
  approval_status: z.string(), event_tickets: z.array(z.object({ checked_in_at: timestamp.nullable().optional() })),
});
const pageSchema = z.object({ entries: z.array(guestSchema), has_more: z.boolean(), next_cursor: z.string().nullable().optional() });
const count = z.object({ rsvps: z.number().int().nonnegative(), tickets: z.number().int().nonnegative() });
const eventSchema = z.object({ view: z.literal("manage"), guest_status_to_counts: z.object({ checked_in: count, approved: count }) });
const metadata = {
  client_id: "https://gist.githubusercontent.com/faw01/01e66ee60aed3d48a0f06415749b344a/raw/client.json",
  client_name: "Luma Wall local connection", redirect_uris: ["http://127.0.0.1:47822/callback"],
  grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
};
export async function openLuma(owner: string, ledger: Ledger, signal: AbortSignal) {
  const connection = ledger.connection;
  const provider: OAuthClientProvider = {
    redirectUrl: metadata.redirect_uris[0], clientMetadata: metadata, clientMetadataUrl: metadata.client_id,
    clientInformation: () => connection.client, tokens: () => connection.tokens,
    async saveTokens(tokens) {
      await updateLedger((value) => {
        if (value.syncLease?.owner !== owner || value.syncLease.until <= Date.now()) throw new Error("Luma lease expired.");
        value.connection.tokens = tokens;
        return { value, result: undefined, changed: true };
      });
      connection.tokens = tokens;
    },
    redirectToAuthorization() { throw new Error("Reconnect Luma from the setup command."); },
    saveCodeVerifier() {}, codeVerifier() { throw new Error("Interactive authorization is required."); },
  };
  const client = new Client({ name: "grokbot-live", version: "1.1.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL("https://mcp.luma.com"), { authProvider: provider, requestInit: { signal } }));
  } catch (error) { await client.close().catch(() => undefined); throw error; }
  async function read(name: string, args: Record<string, string | number>): Promise<unknown> {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 8_000, signal });
    if (result.isError) throw new Error(`Luma ${name} failed.`);
    const content = z.array(z.object({ type: z.string(), text: z.string().optional() })).parse(result.content);
    const block = content.find((item) => item.type === "text");
    if (!block || typeof block.text !== "string") throw new Error("Luma returned no data.");
    return JSON.parse(block.text);
  }
  return {
    close: () => client.close(),
    async fingerprint() {
      const event = eventSchema.parse(await read("get_event", { event_id: ledger.eventId }));
      return JSON.stringify(event.guest_status_to_counts);
    },
    async guests() {
      const guests = new Map<string, z.infer<typeof guestSchema>>();
      const cursors = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = pageSchema.parse(await read("list_guests", { event_id: ledger.eventId, approval_status: "approved", limit: 50, ...(cursor ? { cursor } : {}) }));
        for (const guest of page.entries) if (guest.approval_status === "approved") guests.set(guest.id, guest);
        if (!page.has_more) return [...guests.values()];
        if (!page.next_cursor || cursors.has(page.next_cursor) || cursors.size >= 100) throw new Error("Luma pagination did not finish.");
        cursor = page.next_cursor; cursors.add(cursor);
      } while (true);
    },
  };
}
