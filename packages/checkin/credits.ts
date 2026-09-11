import type { Board, CreditCheck, CreditStatus } from "./board";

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
