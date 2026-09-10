import { describe, expect, it } from "vitest";
import { emptyBoard } from "./checkin";
import { reconcileGuests } from "./reconcile";

const guest = (id: string, checked: boolean) => ({
  event_tickets: [{ checked_in_at: checked ? "2026-09-11T12:00:00Z" : null }],
  id,
  user_email: `${id}@example.com`,
  user_name: id,
});
describe("mirror Luma attendance", () => {
  it("removes an undone check-in and preserves the original credit on re-check-in", () => {
    const first = reconcileGuests(emptyBoard({ unusedCodes: ["ONE", "TWO"] }), [
      guest("Faw", true),
    ]);
    const undone = reconcileGuests(first, [guest("Faw", false)]);
    expect(undone.checkIns).toHaveLength(0);
    expect(undone.creditByEmail["faw@example.com"]).toBe("ONE");
    expect(undone.unusedCodes).toEqual(["TWO"]);
    const again = reconcileGuests(undone, [guest("Faw", true)]);
    expect(again.checkIns).toHaveLength(1);
    expect(again.creditByEmail["faw@example.com"]).toBe("ONE");
    expect(again.unusedCodes).toEqual(["TWO"]);
  });
  it("replaces the active guest even when the total count stays the same", () => {
    const first = reconcileGuests(emptyBoard({ unusedCodes: ["ONE", "TWO"] }), [
      guest("A", true),
      guest("B", false),
    ]);
    const next = reconcileGuests(first, [guest("A", false), guest("B", true)]);
    expect(next.checkIns.map((g) => g.guestId)).toEqual(["B"]);
    expect(next.creditByEmail).toEqual({
      "a@example.com": "ONE",
      "b@example.com": "TWO",
    });
  });
  it("removes guests no longer in the approved roster without returning used codes", () => {
    const first = reconcileGuests(emptyBoard({ unusedCodes: ["ONE"] }), [
      guest("A", true),
    ]);
    const next = reconcileGuests(first, []);
    expect(next.checkIns).toEqual([]);
    expect(next.creditByEmail["a@example.com"]).toBe("ONE");
    expect(next.unusedCodes).toEqual([]);
  });
});
