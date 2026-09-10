import { describe, expect, it } from "vitest";
import { parseLumaWebhook } from "./luma";
import { guestId } from "./types";

describe("parseLumaWebhook", () => {
  it("reads a checked-in guest.updated ticket", () => {
    const parsed = parseLumaWebhook({
      type: "guest.updated",
      data: {
        id: "gst-faw",
        user_email: "faw@example.com",
        user_first_name: "Faw",
        user_name: "Faw Ali",
        event_tickets: [
          { id: "tkt-1", checked_in_at: "2026-09-03T12:00:00.000Z" },
        ],
      },
    });
    expect(parsed).toEqual({
      kind: "guest",
      guest: {
        guestId: guestId("gst-faw"),
        email: "faw@example.com",
        firstName: "Faw",
        checkedInAt: Date.parse("2026-09-03T12:00:00.000Z"),
      },
    });
  });

  it("falls back to the first word of user_name", () => {
    const parsed = parseLumaWebhook({
      type: "guest.updated",
      data: {
        id: "gst-2",
        user_email: "aishah@example.com",
        user_first_name: null,
        user_name: "Aishah Rahman",
        event_tickets: [
          { id: "tkt-2", checked_in_at: "2026-09-03T12:01:00.000Z" },
        ],
      },
    });
    expect(parsed.kind).toBe("guest");
    if (parsed.kind === "guest") {
      expect(parsed.guest.firstName).toBe("Aishah");
    }
  });

  it("treats a missing checked_in_at as not checked in", () => {
    const parsed = parseLumaWebhook({
      type: "guest.updated",
      data: {
        id: "gst-3",
        user_email: "ravi@example.com",
        user_first_name: "Ravi",
        event_tickets: [{ id: "tkt-3", checked_in_at: null }],
      },
    });
    expect(parsed.kind).toBe("guest");
    if (parsed.kind === "guest") {
      expect(parsed.guest.checkedInAt).toBeNull();
    }
  });

  it("ignores other event types", () => {
    expect(
      parseLumaWebhook({ type: "guest.registered", data: { id: "gst-x" } }),
    ).toEqual({ kind: "ignored", reason: "unknown-type" });
  });
});
