import { describe, expect, it } from "vitest";
import { renderCreditEmail } from "./creditEmail";

describe("renderCreditEmail", () => {
  it("names the product as Grok Bot credits and includes the code", () => {
    const mail = renderCreditEmail({
      firstName: "faw",
      code: "GB-001",
      eventName: "Grok Bot Meetup Kuala Lumpur",
    });
    expect(mail.subject).toBe("Your Grok Bot credits from Grok Bot Meetup Kuala Lumpur");
    expect(mail.text).toContain("GB-001");
    expect(mail.html).toContain("GB-001");
    expect(mail.text).toContain("Hi faw,");
    expect(mail.text).not.toMatch(/cursor/i);
    expect(mail.html).not.toMatch(/cursor/i);
  });

  it("falls back to a neutral greeting and escapes html", () => {
    const mail = renderCreditEmail({
      firstName: "   ",
      code: "<GB-002>",
      eventName: "KL",
      redeemUrl: "https://example.com/redeem?x=1&y=2",
    });
    expect(mail.text).toContain("Hi there,");
    expect(mail.html).toContain("&lt;GB-002&gt;");
    expect(mail.html).toContain("https://example.com/redeem?x=1&amp;y=2");
    expect(mail.text).toContain("Redeem them here: https://example.com/redeem?x=1&y=2");
  });
});
