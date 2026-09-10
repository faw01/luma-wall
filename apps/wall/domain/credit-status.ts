import { z } from "zod";

export const creditObservationSchema = z.object({
  at: z.number(),
  detail: z.string(),
  status: z.enum(["available", "redeemed", "unavailable"]),
});
export const creditCheckSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("confirmed"),
    observation: creditObservationSchema,
  }),
  z.object({ at: z.number(), kind: z.literal("unknown"), reason: z.string() }),
]);
export const creditStatusSchema = z.object({
  firstObservedRedeemedAt: z.number().nullable(),
  lastConfirmed: creditObservationSchema.nullable(),
  latest: creditCheckSchema,
});
export type CreditCheck = z.infer<typeof creditCheckSchema>;
export type CreditStatus = z.infer<typeof creditStatusSchema>;

export function recordCreditCheck(
  previous: CreditStatus | undefined,
  check: CreditCheck
): CreditStatus {
  if (
    previous &&
    attemptedAt(previous) >
      (check.kind === "confirmed" ? check.observation.at : check.at)
  ) {
    return previous;
  }
  return {
    firstObservedRedeemedAt:
      previous?.firstObservedRedeemedAt ??
      (check.kind === "confirmed" && check.observation.status === "redeemed"
        ? check.observation.at
        : null),
    lastConfirmed:
      check.kind === "confirmed"
        ? check.observation
        : (previous?.lastConfirmed ?? null),
    latest: check,
  };
}

export function attemptedAt(record: CreditStatus): number {
  return record.latest.kind === "confirmed"
    ? record.latest.observation.at
    : record.latest.at;
}
