import { describe, expect, it } from "vitest";
import { emptyBoard } from "./checkin";
import { ingestWebhook } from "./ingest";

const payload = {
  type: "guest.updated",
  data: {
    id: "gst-faw",
    user_email: "faw@example.com",
    user_first_name: "faw",
    event_tickets: [{ id: "tkt-1", checked_in_at: "2026-09-03T12:00:00.000Z" }],
  },
};

describe("ingestWebhook", () => {
  it("counts once and assigns one code across duplicate deliveries", () => {
    const start = emptyBoard({ unusedCodes: ["GB-001"] });
    const first = ingestWebhook(start, payload);
    const second = ingestWebhook(first.state, payload);

    expect(first.effect.kind).toBe("checkedIn");
    expect(first.credit).toEqual({ kind: "code", code: "GB-001" });
    expect(second.effect.kind).toBe("duplicate");
    expect(second.credit).toBeNull();
    expect(second.state.checkIns).toHaveLength(1);
    expect(second.state.creditByEmail["faw@example.com"]).toBe("GB-001");
    expect(second.state.unusedCodes).toEqual([]);
  });
});
