import "server-only";
import { z } from "zod";
import type { CreditCheck } from "@/domain/creditStatus";

const responseSchema = z.object({
  isValid: z.boolean().optional(),
  userIsEligible: z.boolean().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  description: z.string().optional(),
  metadata: z.object({ title: z.string().optional(), description: z.string().optional() }).optional(),
});

export function classifyCreditResponse(payload: unknown, at: number): CreditCheck {
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) return { kind: "unknown", at, reason: "Unexpected provider response." };
  const value = parsed.data;
  const text = [value.title, value.message, value.description, value.metadata?.title, value.metadata?.description].filter(Boolean).join(" ").toLowerCase();
  if (/already been used|already been redeemed|used up|maximum number of times/.test(text)) {
    return { kind: "confirmed", observation: { status: "redeemed", at, detail: "Provider reports this code has already been redeemed." } };
  }
  if (value.isValid === true && value.userIsEligible !== false) {
    return { kind: "confirmed", observation: { status: "available", at, detail: "Provider reports this code is available. Individual account eligibility is not verified." } };
  }
  if (/code (?:has )?expired|code has been expired|code is (?:invalid|expired)|invalid (?:referral )?code/.test(text)) {
    return { kind: "confirmed", observation: { status: "unavailable", at, detail: "Provider reports an invalid or expired code. Redemption is not confirmed." } };
  }
  return { kind: "unknown", at, reason: "Provider did not confirm availability or redemption." };
}

export async function checkCursorCredit(code: string, signal?: AbortSignal): Promise<{ check: CreditCheck; rateLimited: boolean }> {
  try {
    const response = await fetch("https://cursor.com/api/dashboard/check-referral-code", {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json", Origin: "https://cursor.com" },
      body: JSON.stringify({ referralCode: code }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
    });
    if (!response.ok) return {
      check: { kind: "unknown", at: Date.now(), reason: `Provider status check returned HTTP ${response.status}.` },
      rateLimited: response.status === 429,
    };
    return { check: classifyCreditResponse(await response.json(), Date.now()), rateLimited: false };
  } catch {
    return { check: { kind: "unknown", at: Date.now(), reason: "Provider status check did not complete." }, rateLimited: false };
  }
}
