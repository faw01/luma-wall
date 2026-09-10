import { expect, it } from "vitest";
import { emptyBoard } from "./checkin";
import { creditReport } from "./credit-report";
import { recordCreditCheck } from "./credit-status";
import { ingestWebhook } from "./ingest";
import { reconcileGuests } from "./reconcile";

it("retains confirmed redemption through a later timeout and ignores older results", () => {
  const used = recordCreditCheck(undefined, {
    kind: "confirmed",
    observation: { at: 100, detail: "Already used", status: "redeemed" },
  });
  const failed = recordCreditCheck(used, {
    at: 200,
    kind: "unknown",
    reason: "Timeout",
  });
  expect(failed.lastConfirmed).toEqual(used.lastConfirmed);
  expect(failed.firstObservedRedeemedAt).toBe(100);
  expect(failed.latest.kind).toBe("unknown");
  expect(
    recordCreditCheck(failed, {
      kind: "confirmed",
      observation: { at: 50, detail: "Older result", status: "available" },
    })
  ).toEqual(failed);
});

it("keeps check-in, email failure and unredeemed status separate through undo and recheck", () => {
  const payload = {
    data: {
      event_tickets: [{ checked_in_at: "2026-09-19T06:00:00Z" }],
      id: "one",
      user_email: "one@example.com",
      user_name: "=Guest",
    },
    type: "guest.updated",
  };
  let board = ingestWebhook(
    emptyBoard({ unusedCodes: ["SYNTHETIC-A", "SYNTHETIC-B"] }),
    payload
  ).state;
  board.creditEmails["one@example.com"] = { at: 20, status: "failed" };
  board.creditStatuses["SYNTHETIC-A"] = recordCreditCheck(undefined, {
    kind: "confirmed",
    observation: { at: 30, detail: "Available", status: "available" },
  });
  const arrived = creditReport(board);
  expect(arrived).toContain(
    '"SYNTHETIC-A","one@example.com","\'=Guest","yes","assigned","failed","available"'
  );
  board = reconcileGuests(board, []);
  expect(creditReport(board)).toContain(
    '"SYNTHETIC-A","one@example.com","","no","assigned","failed","available"'
  );
  board = ingestWebhook(board, payload).state;
  expect(board.creditByEmail["one@example.com"]).toBe("SYNTHETIC-A");
  expect(board.unusedCodes).toEqual(["SYNTHETIC-B"]);
  expect(board.creditStatuses["SYNTHETIC-A"].lastConfirmed?.status).toBe(
    "available"
  );
});
