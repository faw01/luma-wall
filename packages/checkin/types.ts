import type { CreditStatus } from "./credit-status";

export type GuestId = string & { readonly __brand: "GuestId" };

export function guestId(value: string): GuestId {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error("guest id is empty");
  }
  return trimmed as GuestId;
}

export type CheckIn = {
  guestId: GuestId;
  firstName: string;
  email: string;
  checkedInAt: number;
};

export type CreditEmailStatus = "sent" | "failed" | "skipped" | "sending";

export type CreditEmailRecord = {
  status: CreditEmailStatus;
  /** Unix ms when the send was attempted. */
  at: number;
  /** Provider message id when the send succeeded. */
  id?: string;
  /** Provider or network error when it failed. */
  error?: string;
};

export type BoardState = {
  capacity: number;
  checkIns: CheckIn[];
  lastPrompt: string;
  creditByEmail: Record<string, string>;
  unusedCodes: string[];
  creditStatuses: Record<string, CreditStatus>;
  /** Keyed by normalised email. Only guests who received a code appear here. */
  creditEmails: Record<string, CreditEmailRecord>;
};

export type CheckInEffect =
  | { kind: "checkedIn"; checkIn: CheckIn }
  | { kind: "duplicate"; guestId: GuestId }
  | { kind: "ignored"; reason: "not-checked-in" | "unknown-type" };

export type CreditResult =
  | { kind: "code"; code: string }
  | { kind: "alreadySent" }
  | { kind: "noneAvailable" };

export type ParsedGuest = {
  guestId: GuestId;
  email: string;
  firstName: string;
  checkedInAt: number | null;
};

export const WAITING_PROMPT = "waiting for the first guest";
export const DEFAULT_CAPACITY = 100;
