import "server-only";
import type { CreditCheck } from "@repo/checkin/credit-status";
import { z } from "zod";

const responseSchema = z.object({
  description: z.string().optional(),
  isValid: z.boolean().optional(),
  message: z.string().optional(),
  metadata: z
    .object({
      description: z.string().optional(),
      title: z.string().optional(),
    })
    .optional(),
  title: z.string().optional(),
  userIsEligible: z.boolean().optional(),
});

const REDEEMED_TEXT =
  /already been used|already been redeemed|used up|maximum number of times/;
const INVALID_OR_EXPIRED_TEXT =
  /code (?:has )?expired|code has been expired|code is (?:invalid|expired)|invalid (?:referral )?code/;

export function classifyCreditResponse(
  payload: unknown,
  at: number
): CreditCheck {
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) {
    return { at, kind: "unknown", reason: "Unexpected provider response." };
  }
  const value = parsed.data;
  const text = [
    value.title,
    value.message,
    value.description,
    value.metadata?.title,
    value.metadata?.description,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (REDEEMED_TEXT.test(text)) {
    return {
      kind: "confirmed",
      observation: {
        at,
        detail: "Provider reports this code has already been redeemed.",
        status: "redeemed",
      },
    };
  }
  if (value.isValid === true && value.userIsEligible !== false) {
    return {
      kind: "confirmed",
      observation: {
        at,
        detail:
          "Provider reports this code is available. Individual account eligibility is not verified.",
        status: "available",
      },
    };
  }
  if (INVALID_OR_EXPIRED_TEXT.test(text)) {
    return {
      kind: "confirmed",
      observation: {
        at,
        detail:
          "Provider reports an invalid or expired code. Redemption is not confirmed.",
        status: "unavailable",
      },
    };
  }
  return {
    at,
    kind: "unknown",
    reason: "Provider did not confirm availability or redemption.",
  };
}

export async function checkCursorCredit(
  code: string,
  signal?: AbortSignal
): Promise<{ check: CreditCheck; rateLimited: boolean }> {
  try {
    const response = await fetch(
      "https://cursor.com/api/dashboard/check-referral-code",
      {
        body: JSON.stringify({ referralCode: code }),
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://cursor.com",
        },
        method: "POST",
        redirect: "error",
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
          : AbortSignal.timeout(8000),
      }
    );
    if (!response.ok) {
      return {
        check: {
          at: Date.now(),
          kind: "unknown",
          reason: `Provider status check returned HTTP ${response.status}.`,
        },
        rateLimited: response.status === 429,
      };
    }
    return {
      check: classifyCreditResponse(await response.json(), Date.now()),
      rateLimited: false,
    };
  } catch {
    return {
      check: {
        at: Date.now(),
        kind: "unknown",
        reason: "Provider status check did not complete.",
      },
      rateLimited: false,
    };
  }
}
