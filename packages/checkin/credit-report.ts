import type { CreditStatus } from "./credit-status";
import { attemptedAt } from "./credit-status";
import type { BoardState } from "./types";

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

export function creditReport(board: BoardState): string {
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
