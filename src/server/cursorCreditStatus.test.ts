import { afterEach, expect, it, vi } from "vitest";
import { checkCursorCredit, classifyCreditResponse } from "./cursorCreditStatus";
vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllGlobals());

it("distinguishes available credit from already redeemed credit using the observed provider responses", () => {
  expect(classifyCreditResponse({ isValid: true, userIsEligible: true, metadata: { title: "You've received a $30.00 credit!" } }, 1)).toMatchObject({ kind: "confirmed", observation: { status: "available", at: 1 } });
  expect(classifyCreditResponse({ metadata: { title: "Sorry, this code has already been used", description: "Each referral code can only be redeemed once." } }, 2)).toMatchObject({ kind: "confirmed", observation: { status: "redeemed", at: 2 } });
});

it("does not call an invalid, ineligible or unrecognized response redeemed", () => {
  expect(classifyCreditResponse({ isValid: false, metadata: { title: "This code has expired" } }, 1)).toMatchObject({ kind: "confirmed", observation: { status: "unavailable" } });
  for (const payload of [null, {}, { isValid: false }, { isValid: true, userIsEligible: false }, { isValid: "true" }]) {
    expect(classifyCreditResponse(payload, 1)).toMatchObject({ kind: "unknown" });
  }
});

it("only calls the validation endpoint, with no cookies or redirects, and reports rate limiting", async () => {
  const fetcher = vi.fn(async () => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await checkCursorCredit("SYNTHETIC-CODE")).toMatchObject({ rateLimited: true, check: { kind: "unknown" } });
  expect(fetcher).toHaveBeenCalledWith("https://cursor.com/api/dashboard/check-referral-code", expect.objectContaining({
    method: "POST", redirect: "error", body: JSON.stringify({ referralCode: "SYNTHETIC-CODE" }),
    headers: { "Content-Type": "application/json", Origin: "https://cursor.com" },
  }));
});

it("preserves uncertainty on network failures", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  expect(await checkCursorCredit("SYNTHETIC-CODE")).toMatchObject({ rateLimited: false, check: { kind: "unknown" } });
});
