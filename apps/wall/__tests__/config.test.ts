import { afterEach, describe, expect, it, vi } from "vitest";
import { creditRedeemUrl } from "../server/config";

afterEach(() => vi.unstubAllEnvs());

describe("creditRedeemUrl", () => {
  it("builds a separate redemption link for each assigned code", () => {
    vi.stubEnv("CREDIT_REDEEM_URL", "https://example.com/redeem?code={code}");
    expect(creditRedeemUrl("GB-001")).toBe(
      "https://example.com/redeem?code=GB-001"
    );
    expect(creditRedeemUrl("GB &+02")).toBe(
      "https://example.com/redeem?code=GB%20%26%2B02"
    );
  });

  it("preserves a shared redemption page without a placeholder", () => {
    vi.stubEnv("CREDIT_REDEEM_URL", "https://example.com/redeem");
    expect(creditRedeemUrl("GB-001")).toBe("https://example.com/redeem");
  });

  it("omits the link when it is not configured", () => {
    vi.stubEnv("CREDIT_REDEEM_URL", "");
    expect(creditRedeemUrl("GB-001")).toBeUndefined();
  });
});
