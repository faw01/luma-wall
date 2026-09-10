import { z } from "zod";

export const creditObservationSchema = z.object({
  status: z.enum(["available", "redeemed", "unavailable"]),
  at: z.number(),
  detail: z.string(),
});
export const creditCheckSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("confirmed"), observation: creditObservationSchema }),
  z.object({ kind: z.literal("unknown"), at: z.number(), reason: z.string() }),
]);
export const creditStatusSchema = z.object({
  latest: creditCheckSchema,
  lastConfirmed: creditObservationSchema.nullable(),
  firstObservedRedeemedAt: z.number().nullable(),
});
export type CreditCheck = z.infer<typeof creditCheckSchema>;
export type CreditStatus = z.infer<typeof creditStatusSchema>;

export function recordCreditCheck(previous: CreditStatus | undefined, check: CreditCheck): CreditStatus {
  if (previous && attemptedAt(previous) > (check.kind === "confirmed" ? check.observation.at : check.at)) return previous;
  return {
    latest: check,
    lastConfirmed: check.kind === "confirmed" ? check.observation : previous?.lastConfirmed ?? null,
    firstObservedRedeemedAt: previous?.firstObservedRedeemedAt ??
      (check.kind === "confirmed" && check.observation.status === "redeemed" ? check.observation.at : null),
  };
}

export function attemptedAt(record: CreditStatus): number {
  return record.latest.kind === "confirmed" ? record.latest.observation.at : record.latest.at;
}
