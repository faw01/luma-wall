import {
  OAuthClientInformationSchema,
  OAuthTokensSchema,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { creditStatusSchema } from "@repo/checkin/credit-status";
import { guestId } from "@repo/checkin/types";
import { z } from "zod";

export const boardSchema = z.object({
  capacity: z.number().int().positive(),
  checkIns: z.array(
    z.object({
      checkedInAt: z.number(),
      email: z.string(),
      firstName: z.string(),
      guestId: z.string().min(1).transform(guestId),
    })
  ),
  creditByEmail: z.record(z.string(), z.string().min(1)),
  creditEmails: z.record(
    z.string(),
    z.object({
      at: z.number(),
      error: z.string().optional(),
      id: z.string().optional(),
      status: z.enum(["sent", "failed", "skipped", "sending"]),
    })
  ),
  creditStatuses: z.record(z.string(), creditStatusSchema).default({}),
  lastPrompt: z.string(),
  unusedCodes: z.array(z.string().min(1)),
});
export const ledgerSchema = z.object({
  board: boardSchema,
  connection: z.object({
    client: OAuthClientInformationSchema,
    tokens: OAuthTokensSchema,
  }),
  creditAudit: z
    .object({
      lease: z.object({ owner: z.string(), until: z.number() }).nullable(),
      retryAt: z.number(),
    })
    .default({ lease: null, retryAt: 0 }),
  eventId: z.string().min(1),
  lastSyncAt: z.number().nullable(),
  nextSyncAt: z.number(),
  rosterCount: z.number().int().nonnegative(),
  syncLease: z.object({ owner: z.string(), until: z.number() }).nullable(),
  syncRetryAt: z.number().default(0),
  version: z.literal(1),
});
export type Ledger = z.infer<typeof ledgerSchema>;
const LEDGER_NAMESPACE = /^[a-z0-9-]+$/;
export function ledgerPath() {
  const prefix =
    process.env.BOARD_BLOB_PREFIX ??
    (process.env.VERCEL_ENV === "production" ? "production" : "development");
  if (!LEDGER_NAMESPACE.test(prefix)) {
    throw new Error("Invalid ledger namespace.");
  }
  return `${prefix}/ledger.json`;
}
