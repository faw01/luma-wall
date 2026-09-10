import { z } from "zod";
import { OAuthClientInformationSchema, OAuthTokensSchema } from "@modelcontextprotocol/sdk/shared/auth.js";
import { guestId } from "@/domain/types";
import { creditStatusSchema } from "@/domain/creditStatus";

export const boardSchema = z.object({
  capacity: z.number().int().positive(),
  checkIns: z.array(z.object({ guestId: z.string().min(1).transform(guestId), firstName: z.string(), email: z.string(), checkedInAt: z.number() })),
  lastPrompt: z.string(), creditByEmail: z.record(z.string(), z.string().min(1)), unusedCodes: z.array(z.string().min(1)),
  creditStatuses: z.record(z.string(), creditStatusSchema).default({}),
  creditEmails: z.record(z.string(), z.object({ status: z.enum(["sent", "failed", "skipped", "sending"]), at: z.number(), id: z.string().optional(), error: z.string().optional() })),
});
export const ledgerSchema = z.object({
  version: z.literal(1), eventId: z.string().min(1), board: boardSchema,
  nextSyncAt: z.number(), syncRetryAt: z.number().default(0), lastSyncAt: z.number().nullable(), rosterCount: z.number().int().nonnegative(),
  syncLease: z.object({ owner: z.string(), until: z.number() }).nullable(),
  creditAudit: z.object({ lease: z.object({ owner: z.string(), until: z.number() }).nullable(), retryAt: z.number() }).default({ lease: null, retryAt: 0 }),
  connection: z.object({ client: OAuthClientInformationSchema, tokens: OAuthTokensSchema }),
});
export type Ledger = z.infer<typeof ledgerSchema>;
export function ledgerPath() {
  const prefix = process.env.BOARD_BLOB_PREFIX ?? (process.env.VERCEL_ENV === "production" ? "production" : "development");
  if (!/^[a-z0-9-]+$/.test(prefix)) throw new Error("Invalid ledger namespace.");
  return `${prefix}/ledger.json`;
}
