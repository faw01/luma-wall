import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyLumaSignature } from "./signature";

const SECRET = "whsec_test_secret";
const BODY = '{"type":"guest.updated","data":{"id":"gst-1"}}';

function sign(secret: string, timestamp: string, body: string): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

describe("verifyLumaSignature", () => {
  it("accepts a matching t=,v1= HMAC of timestamp.body", () => {
    const header = sign(SECRET, "1725000000", BODY);
    expect(
      verifyLumaSignature({
        secret: SECRET,
        header,
        body: BODY,
        nowMs: 1_725_000_000_000,
      }),
    ).toBe(true);
  });

  it("rejects a tampered body", () => {
    const header = sign(SECRET, "1725000000", BODY);
    expect(
      verifyLumaSignature({
        secret: SECRET,
        header,
        body: '{"type":"guest.updated","data":{"id":"gst-2"}}',
        nowMs: 1_725_000_000_000,
      }),
    ).toBe(false);
  });

  it("rejects a missing or malformed header", () => {
    expect(
      verifyLumaSignature({
        secret: SECRET,
        header: null,
        body: BODY,
        nowMs: 1_725_000_000_000,
      }),
    ).toBe(false);
  });

  it("rejects a stale timestamp", () => {
    const header = sign(SECRET, "1725000000", BODY);
    expect(
      verifyLumaSignature({
        secret: SECRET,
        header,
        body: BODY,
        nowMs: 1_725_000_000_000 + 6 * 60 * 1000,
      }),
    ).toBe(false);
  });
});
