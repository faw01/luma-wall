import "server-only";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import type { Ledger } from "./hosted-schema";
import { updateLedger } from "./hosted-store";

const timestamp = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)));
const guestSchema = z.object({
  approval_status: z.string(),
  event_tickets: z.array(
    z.object({ checked_in_at: timestamp.nullable().optional() })
  ),
  id: z.string().min(1),
  user_email: z
    .string()
    .email()
    .or(z.literal(""))
    .nullable()
    .transform((value) => value ?? ""),
  user_name: z.string(),
});
const pageSchema = z.object({
  entries: z.array(guestSchema),
  has_more: z.boolean(),
  next_cursor: z.string().nullable().optional(),
});
const count = z.object({
  rsvps: z.number().int().nonnegative(),
  tickets: z.number().int().nonnegative(),
});
const eventSchema = z.object({
  guest_status_to_counts: z.object({ approved: count, checked_in: count }),
  view: z.literal("manage"),
});
const metadata = {
  client_id:
    "https://gist.githubusercontent.com/faw01/01e66ee60aed3d48a0f06415749b344a/raw/client.json",
  client_name: "Luma Wall local connection",
  grant_types: ["authorization_code", "refresh_token"],
  redirect_uris: ["http://127.0.0.1:47822/callback"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};
export async function openLuma(
  owner: string,
  ledger: Ledger,
  signal: AbortSignal
) {
  const { connection } = ledger;
  const provider: OAuthClientProvider = {
    clientInformation: () => connection.client,
    clientMetadata: metadata,
    clientMetadataUrl: metadata.client_id,
    codeVerifier() {
      throw new Error("Interactive authorization is required.");
    },
    redirectToAuthorization() {
      throw new Error("Reconnect Luma from the setup command.");
    },
    redirectUrl: metadata.redirect_uris[0],
    saveCodeVerifier() {
      // Intentionally empty: this provider never stores a code verifier because
      // interactive authorization is not supported here.
    },
    async saveTokens(tokens) {
      await updateLedger((value) => {
        if (
          value.syncLease?.owner !== owner ||
          value.syncLease.until <= Date.now()
        ) {
          throw new Error("Luma lease expired.");
        }
        value.connection.tokens = tokens;
        return { changed: true, result: undefined, value };
      });
      connection.tokens = tokens;
    },
    tokens: () => connection.tokens,
  };
  const client = new Client({ name: "grokbot-live", version: "1.1.0" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL("https://mcp.luma.com"), {
        authProvider: provider,
        requestInit: { signal },
      })
    );
  } catch (error) {
    await client.close().catch(() => undefined);
    throw error;
  }
  async function read(
    name: string,
    args: Record<string, string | number>
  ): Promise<unknown> {
    const result = await client.callTool({ arguments: args, name }, undefined, {
      signal,
      timeout: 8000,
    });
    if (result.isError) {
      throw new Error(`Luma ${name} failed.`);
    }
    const content = z
      .array(z.object({ text: z.string().optional(), type: z.string() }))
      .parse(result.content);
    const block = content.find((item) => item.type === "text");
    if (!block || typeof block.text !== "string") {
      throw new Error("Luma returned no data.");
    }
    return JSON.parse(block.text);
  }
  return {
    close: () => client.close(),
    async fingerprint() {
      const event = eventSchema.parse(
        await read("get_event", { event_id: ledger.eventId })
      );
      return JSON.stringify(event.guest_status_to_counts);
    },
    async guests() {
      const guests = new Map<string, z.infer<typeof guestSchema>>();
      const cursors = new Set<string>();
      let cursor: string | undefined;
      for (;;) {
        // biome-ignore lint/performance/noAwaitInLoops: Luma is cursor-paginated, so each page must be fetched after the previous page hands back its cursor.
        const raw = await read("list_guests", {
          approval_status: "approved",
          event_id: ledger.eventId,
          limit: 50,
          ...(cursor ? { cursor } : {}),
        });
        const page = pageSchema.parse(raw);
        for (const guest of page.entries) {
          if (guest.approval_status === "approved") {
            guests.set(guest.id, guest);
          }
        }
        if (!page.has_more) {
          return [...guests.values()];
        }
        if (
          !page.next_cursor ||
          cursors.has(page.next_cursor) ||
          cursors.size >= 100
        ) {
          throw new Error("Luma pagination did not finish.");
        }
        cursor = page.next_cursor;
        cursors.add(cursor);
      }
    },
  };
}
