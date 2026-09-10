import { expect, it } from "vitest";
import { recordCreditCheck } from "./creditStatus";
import { emptyBoard } from "./checkin";
import { ingestWebhook } from "./ingest";
import { reconcileGuests } from "./reconcile";
import { creditReport } from "./creditReport";

it("retains confirmed redemption through a later timeout and ignores older results", () => {
  const used = recordCreditCheck(undefined, { kind: "confirmed", observation: { status: "redeemed", at: 100, detail: "Already used" } });
  const failed = recordCreditCheck(used, { kind: "unknown", at: 200, reason: "Timeout" });
  expect(failed.lastConfirmed).toEqual(used.lastConfirmed);
  expect(failed.firstObservedRedeemedAt).toBe(100);
  expect(failed.latest.kind).toBe("unknown");
  expect(recordCreditCheck(failed, { kind: "confirmed", observation: { status: "available", at: 50, detail: "Older result" } })).toEqual(failed);
});

it("keeps check-in, email failure and unredeemed status separate through undo and recheck", () => {
  const payload = { type: "guest.updated", data: { id: "one", user_name: "=Guest", user_email: "one@example.com", event_tickets: [{ checked_in_at: "2026-09-19T06:00:00Z" }] } };
  let board = ingestWebhook(emptyBoard({ unusedCodes: ["SYNTHETIC-A", "SYNTHETIC-B"] }), payload).state;
  board.creditEmails["one@example.com"] = { status: "failed", at: 20 };
  board.creditStatuses["SYNTHETIC-A"] = recordCreditCheck(undefined, { kind: "confirmed", observation: { status: "available", at: 30, detail: "Available" } });
  const arrived = creditReport(board);
  expect(arrived).toContain('"SYNTHETIC-A","one@example.com","\'=Guest","yes","assigned","failed","available"');
  board = reconcileGuests(board, []);
  expect(creditReport(board)).toContain('"SYNTHETIC-A","one@example.com","","no","assigned","failed","available"');
  board = ingestWebhook(board, payload).state;
  expect(board.creditByEmail["one@example.com"]).toBe("SYNTHETIC-A");
  expect(board.unusedCodes).toEqual(["SYNTHETIC-B"]);
  expect(board.creditStatuses["SYNTHETIC-A"].lastConfirmed?.status).toBe("available");
});
