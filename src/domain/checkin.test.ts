import { describe, expect, it } from "vitest";
import { applyCheckIn, emptyBoard } from "./checkin";
import { guestId } from "./types";

const faw = {
  guestId: guestId("gst-faw"),
  email: "faw@example.com",
  firstName: "faw",
  checkedInAt: 1_725_000_000_000,
};

describe("applyCheckIn", () => {
  it("increments and names the first guest", () => {
    const { state, effect } = applyCheckIn(emptyBoard(), faw);
    expect(effect.kind).toBe("checkedIn");
    expect(state.checkIns).toHaveLength(1);
    expect(state.lastPrompt).toBe("faw just checked in");
  });

  it("does not count the same guest twice", () => {
    const first = applyCheckIn(emptyBoard(), faw);
    const second = applyCheckIn(first.state, {
      ...faw,
      checkedInAt: faw.checkedInAt + 60_000,
    });
    expect(second.effect.kind).toBe("duplicate");
    expect(second.state.checkIns).toHaveLength(1);
    expect(second.state.lastPrompt).toBe("faw just checked in");
  });

  it("ignores guests who have not checked in", () => {
    const { state, effect } = applyCheckIn(emptyBoard(), {
      ...faw,
      checkedInAt: null,
    });
    expect(effect).toEqual({ kind: "ignored", reason: "not-checked-in" });
    expect(state.checkIns).toHaveLength(0);
    expect(state.lastPrompt).toBe("waiting for the first guest");
  });

  it("counts a second distinct guest", () => {
    const afterFaw = applyCheckIn(emptyBoard(), faw);
    const { state, effect } = applyCheckIn(afterFaw.state, {
      guestId: guestId("gst-aishah"),
      email: "aishah@example.com",
      firstName: "aishah",
      checkedInAt: 1_725_000_100_000,
    });
    expect(effect.kind).toBe("checkedIn");
    expect(state.checkIns).toHaveLength(2);
    expect(state.lastPrompt).toBe("aishah just checked in");
  });
});
