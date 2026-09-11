import { afterEach, expect, it, vi } from "vitest";
import {
  checkCursorCredit,
  classifyCreditResponse,
} from "../server/credits/provider";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllGlobals());

it("distinguishes available credit from already redeemed credit using the observed provider responses", () => {
  expect(
    classifyCreditResponse(
      {
        isValid: true,
        metadata: { title: "You've received a $30.00 credit!" },
        userIsEligible: true,
      },
      1
    )
  ).toMatchObject({
    kind: "confirmed",
    observation: { at: 1, status: "available" },
  });
  expect(
    classifyCreditResponse(
      {
        metadata: {
          description: "Each referral code can only be redeemed once.",
          title: "Sorry, this code has already been used",
        },
      },
      2
    )
  ).toMatchObject({
    kind: "confirmed",
    observation: { at: 2, status: "redeemed" },
  });
});

it("does not call an invalid, ineligible or unrecognized response redeemed", () => {
  expect(
    classifyCreditResponse(
      { isValid: false, metadata: { title: "This code has expired" } },
      1
    )
  ).toMatchObject({
    kind: "confirmed",
    observation: { status: "unavailable" },
  });
  for (const payload of [
    null,
    {},
    { isValid: false },
    { isValid: true, userIsEligible: false },
    { isValid: "true" },
  ]) {
    expect(classifyCreditResponse(payload, 1)).toMatchObject({
      kind: "unknown",
    });
  }
});

it("only calls the validation endpoint, with no cookies or redirects, and reports rate limiting", async () => {
  const fetcher = vi.fn(async () => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await checkCursorCredit("SYNTHETIC-CODE")).toMatchObject({
    check: { kind: "unknown" },
    rateLimited: true,
  });
  expect(fetcher).toHaveBeenCalledWith(
    "https://cursor.com/api/dashboard/check-referral-code",
    expect.objectContaining({
      body: JSON.stringify({ referralCode: "SYNTHETIC-CODE" }),
      headers: {
        "Content-Type": "application/json",
        Origin: "https://cursor.com",
      },
      method: "POST",
      redirect: "error",
    })
  );
});

it("preserves uncertainty on network failures", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("offline")))
  );
  expect(await checkCursorCredit("SYNTHETIC-CODE")).toMatchObject({
    check: { kind: "unknown" },
    rateLimited: false,
  });
});
