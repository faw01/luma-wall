import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { emptyBoard } from "@/domain/checkin";
import { renderCreditEmail } from "@/domain/creditEmail";
import { normalizeEmail } from "@/domain/credits";
import { ingestWebhook } from "@/domain/ingest";
import type {
  BoardState,
  CheckInEffect,
  CreditEmailRecord,
  CreditEmailStatus,
  CreditResult,
} from "@/domain/types";
import {
  EVENT,
  boardDataFile,
  creditCodesFromEnv,
  creditRedeemUrl,
  eventCapacity,
} from "./config";
import { mailerFromEnv, type Mailer } from "./mailer";
import { isMissingFile, saveJson } from "./files";

type StoredBoard = Omit<BoardState, "creditEmails" | "creditStatuses"> & Partial<Pick<BoardState, "creditEmails" | "creditStatuses">>;

function seedBoard(): BoardState {
  return emptyBoard({
    capacity: eventCapacity(),
    unusedCodes: [...new Set(creditCodesFromEnv())],
  });
}

function isStoredBoard(value: unknown): value is StoredBoard {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record["capacity"] === "number" &&
    Array.isArray(record["checkIns"]) &&
    typeof record["lastPrompt"] === "string" &&
    typeof record["creditByEmail"] === "object" &&
    record["creditByEmail"] !== null &&
    Array.isArray(record["unusedCodes"])
  );
}

function loadFromDisk(file: string): BoardState {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (isStoredBoard(parsed)) {
      const seeded = creditCodesFromEnv();
      const known = new Set(Object.values(parsed.creditByEmail));
      const unused = new Set(parsed.unusedCodes);
      const extras = [...new Set(seeded)].filter((code) => !known.has(code) && !unused.has(code));
      const creditEmails = { ...parsed.creditEmails };
      for (const [email, record] of Object.entries(creditEmails)) {
        if (record.status === "sending") creditEmails[email] = {
          status: "failed", at: record.at,
          error: "Delivery was interrupted. Check your Sent folder before retrying to avoid a duplicate email.",
        };
      }
      return {
        ...parsed,
        capacity: eventCapacity(),
        unusedCodes: [...parsed.unusedCodes, ...extras],
        creditEmails,
        creditStatuses: parsed.creditStatuses ?? {},
      };
    }
    throw new Error("The saved board ledger is invalid. Restore it before assigning more credits.");
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  return seedBoard();
}

declare global {
  var lumaWallBoards: Map<string, BoardState> | undefined;
  var lumaWallEmailDeliveries: Promise<unknown> | undefined;
}
const boards = globalThis.lumaWallBoards ??= new Map<string, BoardState>();

function commit(state: BoardState): void {
  saveJson(boardDataFile(), state);
  boards.set(boardDataFile(), state);
}

export function getBoard(): BoardState {
  const file = boardDataFile();
  const board = boards.get(file) ?? loadFromDisk(file);
  boards.set(file, board);
  return board;
}

export function resetStore(state: BoardState = seedBoard()): BoardState {
  boards.set(boardDataFile(), state);
  return state;
}

export type IngestOutcome = {
  state: BoardState;
  effect: CheckInEffect;
  credit: CreditResult | null;
  /** Whether a credit email went out for this delivery. */
  email: CreditEmailStatus;
};

type IngestDeps = {
  /** Explicit null disables mail; undefined uses the environment. */
  mailer?: Mailer | null;
  now?: () => number;
  sendEmail?: boolean;
};

let deliveries: Promise<unknown> = Promise.resolve();

/**
 * Apply one Luma payload, then, if a code was just assigned and a mailer is
 * configured, email it. The board increments whether or not the mail sends; a
 * failed send is recorded in the ledger so it can be retried by hand.
 *
 * Persist each assignment before sending mail. Slow mail does not block the
 * next check-in, and its result is merged into the latest ledger.
 */
export async function ingestPayload(
  payload: unknown,
  deps: IngestDeps = {},
): Promise<IngestOutcome> {
  const run = deliveries.then(() => {
    const next = ingestWebhook(getBoard(), payload);
    commit(next.state);
    return next;
  });
  deliveries = run.catch(() => undefined);
  const next = await run;
  let email: CreditEmailStatus = "skipped";
  if (deps.sendEmail !== false && deps.mailer !== null && next.effect.kind === "checkedIn" && next.credit?.kind === "code") {
    email = await sendCreditReceipt(next.effect.checkIn.guestId, deps);
  }
  return { ...next, state: getBoard(), email };
}

export function sendCreditReceipt(guestId: string, deps: IngestDeps = {}): Promise<CreditEmailStatus> {
  const run = (globalThis.lumaWallEmailDeliveries ?? Promise.resolve()).then(async (): Promise<CreditEmailStatus> => {
    const checkIn = getBoard().checkIns.find((entry) => entry.guestId === guestId);
    if (!checkIn) throw new Error("Check this guest in before sending a receipt.");
    const to = normalizeEmail(checkIn.email);
    const code = getBoard().creditByEmail[to];
    if (!code) throw new Error("This guest has no credit assigned.");
    if (getBoard().creditEmails[to]?.status === "sent") return "sent";
    const mailer = deps.mailer === undefined ? mailerFromEnv() : deps.mailer;
    if (!mailer) return "skipped";
    const at = (deps.now ?? Date.now)();
    commit({ ...getBoard(), creditEmails: { ...getBoard().creditEmails, [to]: { status: "sending", at } } });
      const redeemUrl = creditRedeemUrl(code);
      const message = renderCreditEmail({
        firstName: checkIn.firstName,
        code,
        eventName: EVENT.name,
        ...(redeemUrl ? { redeemUrl } : {}),
      });
      const idempotencyKey = `credit-${createHash("sha256").update(`${to}:${code}`).digest("hex")}`;
      const result = await mailer.send({ to, ...message, idempotencyKey }).catch((error: unknown) => ({
        ok: false as const,
        error: error instanceof Error ? error.message : String(error),
      }));
      const email = result.ok ? "sent" : "failed";
      const record: CreditEmailRecord = result.ok
        ? { status: "sent", at, ...(result.id ? { id: result.id } : {}) }
        : { status: "failed", at, error: result.error };
      commit({ ...getBoard(), creditEmails: { ...getBoard().creditEmails, [to]: record } });
      return email;
  });
  globalThis.lumaWallEmailDeliveries = run.catch(() => undefined);
  return run;
}

export async function sendPendingCreditReceipts(deps: IngestDeps = {}): Promise<void> {
  for (const guest of getBoard().checkIns) {
    const email = normalizeEmail(guest.email);
    const status = getBoard().creditEmails[email]?.status;
    if (getBoard().creditByEmail[email] && (!status || status === "skipped")) await sendCreditReceipt(guest.guestId, deps);
  }
}

export type BoardSnapshot = {
  checkedIn: number;
  capacity: number;
  lastPrompt: string;
  lastGuest: string | null;
  /** Newest last. Seeds let the wall draw the same bot for a returning guest. */
  recent: Array<{ name: string; seed: string }>;
};

export function snapshot(): BoardSnapshot {
  const state = getBoard();
  const last = state.checkIns[state.checkIns.length - 1];
  const recent = state.checkIns.map((entry) => ({
    name: entry.firstName,
    seed: entry.guestId,
  }));
  return {
    checkedIn: state.checkIns.length,
    capacity: state.capacity,
    lastPrompt: state.lastPrompt,
    lastGuest: last ? last.firstName : null,
    recent,
  };
}
