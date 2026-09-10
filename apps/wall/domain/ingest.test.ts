import { describe, expect, it } from "vitest";
import { emptyBoard } from "./checkin";
import { ingestWebhook } from "./ingest";

const payload = {
  data: {
    event_tickets: [{ checked_in_at: "2026-09-03T12:00:00.000Z", id: "tkt-1" }],
    id: "gst-faw",
    user_email: "faw@example.com",
    user_first_name: "faw",
  },
  type: "guest.updated",
};

describe("ingestWebhook", () => {
  it("counts once and assigns one code across duplicate deliveries", () => {
    const start = emptyBoard({ unusedCodes: ["GB-001"] });
    const first = ingestWebhook(start, payload);
    const second = ingestWebhook(first.state, payload);

    expect(first.effect.kind).toBe("checkedIn");
    expect(first.credit).toEqual({ code: "GB-001", kind: "code" });
    expect(second.effect.kind).toBe("duplicate");
    expect(second.credit).toBeNull();
    expect(second.state.checkIns).toHaveLength(1);
    expect(second.state.creditByEmail["faw@example.com"]).toBe("GB-001");
    expect(second.state.unusedCodes).toEqual([]);
  });

  it("counts a guest without an email but assigns no code", () => {
    const state = emptyBoard({ unusedCodes: ["GB-001"] });
    const result = ingestWebhook(state, {
      data: {
        event_tickets: [
          { checked_in_at: "2026-09-03T12:00:00.000Z", id: "tkt-1" },
        ],
        id: "gst-anon",
        user_first_name: "anon",
      },
      type: "guest.updated",
    });
    expect(result.effect.kind).toBe("checkedIn");
    expect(result.credit).toBeNull();
    expect(result.state.unusedCodes).toEqual(["GB-001"]);
    expect(result.state.creditByEmail).toEqual({});
  });
});
