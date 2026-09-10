/**
 * Copy for the credit email. Pure so it can be unit-tested and previewed.
 * The product is always called "Grok Bot credits"; nothing else is named.
 */
export type CreditEmailInput = {
  firstName: string;
  code: string;
  eventName: string;
  redeemUrl?: string;
};

export type CreditEmail = {
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderCreditEmail(input: CreditEmailInput): CreditEmail {
  const name = input.firstName.trim() || "there";
  const subject = `Your Grok Bot credits from ${input.eventName}`;
  const redeemLine = input.redeemUrl
    ? `Redeem them here: ${input.redeemUrl}`
    : "Redeem instructions are on the Grok Bot site.";

  const text = [
    `Hi ${name},`,
    "",
    `Thanks for checking in at ${input.eventName}. Here are your Grok Bot credits:`,
    "",
    input.code,
    "",
    redeemLine,
    "",
    "See you at the next one.",
  ].join("\n");

  const redeemHtml = input.redeemUrl
    ? `<p>Redeem them here: <a href="${escapeHtml(input.redeemUrl)}">${escapeHtml(input.redeemUrl)}</a></p>`
    : "<p>Redeem instructions are on the Grok Bot site.</p>";

  const html = [
    '<div style="font-family: -apple-system, Helvetica, Arial, sans-serif; font-size: 16px; line-height: 1.5; color: #000">',
    `<p>Hi ${escapeHtml(name)},</p>`,
    `<p>Thanks for checking in at ${escapeHtml(input.eventName)}. Here are your Grok Bot credits:</p>`,
    `<p style="font-size: 24px; font-weight: 600; letter-spacing: 0.04em">${escapeHtml(input.code)}</p>`,
    redeemHtml,
    "<p>See you at the next one.</p>",
    "</div>",
  ].join("");

  return { subject, text, html };
}
