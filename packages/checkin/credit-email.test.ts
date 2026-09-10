import { describe, expect, it } from "vitest";
import { renderCreditEmail } from "./credit-email";

const CURSOR_MENTION_PATTERN = /cursor/i;

describe("renderCreditEmail", () => {
  it("names the product as Grok Bot credits and includes the code", () => {
    const mail = renderCreditEmail({
      code: "GB-001",
      eventName: "Grok Bot Meetup Kuala Lumpur",
      firstName: "faw",
    });
    expect(mail.subject).toBe(
      "Your Grok Bot credits from Grok Bot Meetup Kuala Lumpur"
    );
    expect(mail.text).toContain("GB-001");
    expect(mail.html).toContain("GB-001");
    expect(mail.text).toContain("Hi faw,");
    expect(mail.text).not.toMatch(CURSOR_MENTION_PATTERN);
    expect(mail.html).not.toMatch(CURSOR_MENTION_PATTERN);
  });

  it("falls back to a neutral greeting and escapes html", () => {
    const mail = renderCreditEmail({
      code: "<GB-002>",
      eventName: "KL",
      firstName: "   ",
      redeemUrl: "https://example.com/redeem?x=1&y=2",
    });
    expect(mail.text).toContain("Hi there,");
    expect(mail.html).toContain("&lt;GB-002&gt;");
    expect(mail.html).toContain("https://example.com/redeem?x=1&amp;y=2");
    expect(mail.text).toContain(
      "Redeem them here: https://example.com/redeem?x=1&y=2"
    );
  });
});
