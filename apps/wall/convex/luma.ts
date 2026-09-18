"use node";

// The safety-net roster poll. Opens Luma's MCP service, reads every approved
// guest, and hands the roster to checkins.applyRoster in one transaction.
//
// Node runtime because @modelcontextprotocol/sdk needs it — which is also why
// this file exports nothing but the action.
//
// The MCP client is rebuilt here rather than imported from @repo/luma/reader:
// that module starts with `import "server-only"`, whose package resolves to a
// module that throws unless the bundler sets the `react-server` condition.
// Convex does not, so importing it would kill the action at module load. Only
// the OAuth client metadata is shared, from @repo/luma/connection — that one
// has no `server-only` and it must not drift from what Luma has registered.
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  OAuthClientInformation,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { lumaClientMetadata } from "@repo/luma/connection";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { type ActionCtx, internalAction } from "./_generated/server";
import { FAST_POLL_MS } from "./lib/event";
import { type ParsedGuest, parseGuestRow } from "./lib/guests";

const LUMA_MCP_URL = "https://mcp.luma.com";
/** Whole-poll budget. Well inside the action limit, and short enough that a
 *  hung Luma cannot overlap the next cron tick. */
const POLL_BUDGET_MS = 25_000;
/** Per tool call, matching packages/luma/reader.ts. */
const TOOL_TIMEOUT_MS = 8000;
const PAGE_LIMIT = 50;
const MAX_PAGES = 100;

type Connection = {
  clientJson: string;
  eventId: string;
  tokensJson: string;
};

/**
 * These mirror the `returns` validators of internal.checkins.applyRoster and of
 * `poll` itself. They are spelled out rather than inferred because http.ts
 * references internal.luma.poll while this file references
 * internal.checkins.*, and the generated `api` type closes that loop —
 * TypeScript gives up with TS7022/TS7023 unless the cycle is cut by an explicit
 * annotation.
 */
type RosterResult = {
  added: number;
  checkedIn: number;
  codesAssigned: number;
  codesExhausted: number;
  removed: number;
  sharedGranted: number;
  updated: number;
};

type PollResult =
  | (RosterResult & { guests: number; ok: true })
  | { ok: false; reason: string };

/** Mirrors the `returns` of internal.checkins.claimFastPoll, same reason. */
type FastLease = { fast: boolean; token: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, string | number>,
  signal: AbortSignal
): Promise<unknown> {
  const result = await client.callTool({ arguments: args, name }, undefined, {
    signal,
    timeout: TOOL_TIMEOUT_MS,
  });
  if (result.isError) {
    throw new Error(`Luma ${name} failed.`);
  }
  const { content } = result;
  if (Array.isArray(content)) {
    for (const block of content) {
      if (
        isRecord(block) &&
        block.type === "text" &&
        typeof block.text === "string"
      ) {
        return JSON.parse(block.text) as unknown;
      }
    }
  }
  throw new Error(`Luma ${name} returned no data.`);
}

/** Every approved guest, all pages. Ported from LumaReader.guests(). */
async function listGuests(
  client: Client,
  eventId: string,
  signal: AbortSignal
): Promise<unknown[]> {
  const byId = new Map<string, unknown>();
  const cursors = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: Luma is cursor-paginated, so each page must wait for the previous page's cursor.
    const raw = await callTool(
      client,
      "list_guests",
      {
        approval_status: "approved",
        event_id: eventId,
        limit: PAGE_LIMIT,
        ...(cursor ? { cursor } : {}),
      },
      signal
    );
    if (!(isRecord(raw) && Array.isArray(raw.entries))) {
      throw new Error("Luma list_guests returned an unexpected shape.");
    }
    for (const entry of raw.entries) {
      if (
        isRecord(entry) &&
        typeof entry.id === "string" &&
        entry.approval_status === "approved"
      ) {
        byId.set(entry.id, entry);
      }
    }
    if (raw.has_more !== true) {
      return [...byId.values()];
    }
    const next = raw.next_cursor;
    if (typeof next !== "string" || cursors.has(next)) {
      throw new Error("Luma pagination did not finish.");
    }
    cursor = next;
    cursors.add(next);
  }
  throw new Error("Luma pagination did not finish.");
}

async function readRoster(
  ctx: ActionCtx,
  conn: Connection,
  signal: AbortSignal
): Promise<unknown[]> {
  const clientInfo = JSON.parse(conn.clientJson) as OAuthClientInformation;
  let tokens = JSON.parse(conn.tokensJson) as OAuthTokens;

  const provider: OAuthClientProvider = {
    clientInformation: () => clientInfo,
    clientMetadata: lumaClientMetadata,
    clientMetadataUrl: lumaClientMetadata.client_id,
    codeVerifier() {
      throw new Error("Interactive authorization is required.");
    },
    redirectToAuthorization() {
      throw new Error("Reconnect Luma from the setup command.");
    },
    redirectUrl: lumaClientMetadata.redirect_uris[0],
    saveCodeVerifier() {
      // Intentionally empty: this provider never performs interactive
      // authorization, so there is no verifier to keep.
    },
    async saveTokens(next: OAuthTokens) {
      // Luma rotates tokens during ordinary reads. Losing a rotation means the
      // next poll starts from a dead refresh token, so this write-back is not
      // optional.
      tokens = next;
      await ctx.runMutation(internal.admin.saveTokens, {
        tokensJson: JSON.stringify(next),
      });
    },
    tokens: () => tokens,
  };

  const client = new Client({ name: "luma-wall-convex", version: "1.0.0" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(LUMA_MCP_URL), {
        authProvider: provider,
        requestInit: { signal },
      })
    );
  } catch (error) {
    await client.close().catch(() => undefined);
    throw error;
  }
  try {
    return await listGuests(client, conn.eventId, signal);
  } finally {
    await client.close().catch(() => undefined);
  }
}

/**
 * One roster reconcile. Extracted from the action so the fast-chain bookkeeping
 * around it reads as bookkeeping and nothing else.
 *
 * Failure is a return value, not a throw. A cron that throws logs a stack and
 * tells the operator nothing; worse, a scheduled retry on a Luma outage would
 * hammer a service that is already down. On failure this records the reason on
 * the event row and leaves the arrivals exactly as they were — a wall showing a
 * slightly stale roster is correct behaviour during an outage; a wall that
 * empties itself is not.
 */
async function runPoll(ctx: ActionCtx): Promise<PollResult> {
  const conn: Connection | null = await ctx.runQuery(
    internal.admin.connection,
    {}
  );
  if (!conn) {
    return {
      ok: false as const,
      reason:
        "Luma is not configured. Run admin:configure and admin:saveConnection.",
    };
  }

  let rows: unknown[];
  try {
    rows = await readRoster(ctx, conn, AbortSignal.timeout(POLL_BUDGET_MS));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await ctx.runMutation(internal.checkins.recordPollFailure, {
      error: reason,
    });
    return { ok: false as const, reason };
  }

  const guests: ParsedGuest[] = [];
  for (const row of rows) {
    const parsed = parseGuestRow(row);
    if (parsed.kind === "guest") {
      guests.push(parsed.guest);
    }
  }

  const result: RosterResult = await ctx.runMutation(
    internal.checkins.applyRoster,
    { guests }
  );

  return {
    added: result.added,
    checkedIn: result.checkedIn,
    codesAssigned: result.codesAssigned,
    codesExhausted: result.codesExhausted,
    guests: guests.length,
    ok: true as const,
    removed: result.removed,
    sharedGranted: result.sharedGranted,
    updated: result.updated,
  };
}

/**
 * The poll, in both of its modes.
 *
 * Called with no argument by the five-minute cron and by the webhook sweep.
 * Called with `fastToken` by itself, once per 30 seconds, while an operator has
 * run admin:goLive.
 *
 * COST: the cron is ~8,640 polls a month and never moves. A live hour adds ~120
 * more (30s cadence) on top of the 12 the cron runs in that hour, so a four-
 * hour door is ~480 extra polls. See crons.ts for the full accounting.
 *
 * THE CHAIN, and why the claim comes first:
 *
 *   - Whether to reschedule is decided by internal.checkins.claimFastPoll, a
 *     mutation, not by this action. Two actions cannot both "notice" they are
 *     in live mode and both start chaining; one transaction on the event row
 *     picks the winner. The cron firing on top of a healthy chain is the case
 *     this exists for, and it loses every time.
 *   - The claim is taken BEFORE the work, so the heartbeat it stamps is what a
 *     later cron tick reads to decide whether this chain is still breathing.
 *   - The reschedule is in a `finally`, so a poll that throws — applyRoster
 *     tripping its roster cap, say — does not silently end live mode. Scheduling
 *     from an action commits immediately rather than with the action, so the
 *     next hop is queued even as the error propagates.
 *   - And if the action is killed outright before the `finally` runs, the
 *     heartbeat goes stale and the next cron tick adopts the token. The chain
 *     is recoverable from every direction except the one where the operator
 *     asked it to stop.
 */
export const poll = internalAction({
  args: { fastToken: v.optional(v.string()) },
  handler: async (ctx, args): Promise<PollResult> => {
    const lease: FastLease = await ctx.runMutation(
      internal.checkins.claimFastPoll,
      args.fastToken === undefined ? {} : { token: args.fastToken }
    );
    if (args.fastToken !== undefined && lease.token === null) {
      console.log(
        `luma poll: fast chain released (${lease.fast ? "claim lost" : "live mode over"})`
      );
    }

    try {
      return await runPoll(ctx);
    } finally {
      if (lease.token !== null) {
        await ctx.scheduler.runAfter(FAST_POLL_MS, internal.luma.poll, {
          fastToken: lease.token,
        });
      }
    }
  },
  returns: v.union(
    v.object({
      added: v.number(),
      checkedIn: v.number(),
      codesAssigned: v.number(),
      codesExhausted: v.number(),
      guests: v.number(),
      ok: v.literal(true),
      removed: v.number(),
      sharedGranted: v.number(),
      updated: v.number(),
    }),
    v.object({ ok: v.literal(false), reason: v.string() })
  ),
});
