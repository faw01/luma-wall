import type { Board, CreditCheck, CreditStatus } from "./board";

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

  return { html, subject, text };
}

export function attemptedAt(record: CreditStatus): number {
  return record.latest.kind === "confirmed"
    ? record.latest.observation.at
    : record.latest.at;
}

/** Fold one provider check into a code's history; an older check never overwrites a newer one. */
export function recordCreditCheck(
  previous: CreditStatus | undefined,
  check: CreditCheck
): CreditStatus {
  if (
    previous &&
    attemptedAt(previous) >
      (check.kind === "confirmed" ? check.observation.at : check.at)
  ) {
    return previous;
  }
  return {
    firstObservedRedeemedAt:
      previous?.firstObservedRedeemedAt ??
      (check.kind === "confirmed" && check.observation.status === "redeemed"
        ? check.observation.at
        : null),
    lastConfirmed:
      check.kind === "confirmed"
        ? check.observation
        : (previous?.lastConfirmed ?? null),
    latest: check,
  };
}

const CSV_FORMULA_INJECTION_PATTERN = /^[=+@-]/;

function lastCheckError(record: CreditStatus | undefined): string {
  if (record?.latest.kind === "unknown") {
    return record.latest.reason;
  }
  if (record) {
    return "";
  }
  return "Not checked yet.";
}

/** One CSV row per code: who holds it, whether they came, what was sent, what the provider last said. */
export function creditReport(board: Board): string {
  const emailByCode = new Map(
    Object.entries(board.creditByEmail).map(([email, code]) => [code, email])
  );
  const codes = [...new Set([...emailByCode.keys(), ...board.unusedCodes])];
  const cell = (input: string) =>
    '"' +
    (CSV_FORMULA_INJECTION_PATTERN.test(input)
      ? `'${input}`
      : input
    ).replaceAll('"', '""') +
    '"';
  const iso = (at: number | null | undefined) =>
    at === null || at === undefined ? "" : new Date(at).toISOString();
  const rows = codes.map((code) => {
    const email = emailByCode.get(code) ?? "";
    const guest = board.checkIns.find(
      (entry) => entry.email.trim().toLowerCase() === email
    );
    const record = board.creditStatuses[code];
    return [
      code,
      email,
      guest?.firstName ?? "",
      guest ? "yes" : "no",
      email ? "assigned" : "unassigned",
      board.creditEmails[email]?.status ?? "not_sent",
      record?.lastConfirmed?.status ?? "unknown",
      iso(record?.lastConfirmed?.at),
      iso(record?.firstObservedRedeemedAt),
      iso(record ? attemptedAt(record) : null),
      lastCheckError(record),
    ]
      .map(cell)
      .join(",");
  });
  return (
    "code,email,first_name,checked_in,assignment_status,email_status,code_status,status_confirmed_at,first_observed_redeemed_at,last_checked_at,last_check_error\n" +
    rows.join("\n") +
    "\n"
  );
}
