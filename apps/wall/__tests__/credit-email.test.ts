import { describe, expect, it } from "vitest";
import { renderCreditEmail } from "../emails/credits";

describe("credit email", () => {
  it("renders the guest's credit link without a separate code block", async () => {
    const message = await renderCreditEmail({
      code: "SAMPLE-123",
      eventName: "Grok Bot Meetup Kuala Lumpur",
      firstName: " Fawwad ",
      redeemUrl: "https://example.com/redeem?code=SAMPLE-123&event=kl",
    });
    expect(message.subject).toBe("Your Grok Bot credits are ready");
    expect(
      message.text.startsWith(
        "Redeem your credits and start using Grok Bot. Enjoy the meetup!\n\n"
      )
    ).toBe(true);
    expect(message.html).toContain(
      "Redeem your credits and start using Grok Bot. Enjoy the meetup!"
    );
    expect(message.text).toContain("Hey Fawwad,");
    expect(message.html).toContain(
      'href="https://example.com/redeem?code=SAMPLE-123&amp;event=kl"'
    );
    expect(message.text).toContain(
      "https://example.com/redeem?code=SAMPLE-123&event=kl"
    );
    expect(message.html).not.toContain("Your code, if you need it");
    expect(message.text).not.toContain("\n\nSAMPLE-123\n");
    expect(message.text).toContain("Enjoy the event.");
    expect(message.html).toContain('href="https://x.ai/bot"');
    expect(message.html).toContain(
      'href="https://cursor.com/dashboard/spending"'
    );
  });

  it("escapes guest-supplied text and keeps a code-only email usable without a link", async () => {
    const message = await renderCreditEmail({
      code: "<SAMPLE>&123",
      eventName: '<script>alert("test")</script>',
      firstName: " ",
    });
    expect(message.text).toContain("Hey there,");
    expect(message.html).toContain("&lt;SAMPLE&gt;&amp;123");
    expect(message.html).not.toContain("<script>");
    expect(message.html).not.toContain('class="email-redeem"');
    expect(message.text).toContain("Your Grok Bot credit code");
  });
});
