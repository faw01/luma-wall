import {
  OAuthClientInformationSchema,
  OAuthTokensSchema,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { boardSchema } from "@repo/checkin/board";
import { z } from "zod";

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
