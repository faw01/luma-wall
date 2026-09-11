import { describe, expect, it } from "vitest";
import { guestId } from "../board";
import { parseLumaWebhook } from "../luma";

describe("parseLumaWebhook", () => {
  it("reads a checked-in guest.updated ticket", () => {
    const parsed = parseLumaWebhook({
      data: {
        event_tickets: [
          { checked_in_at: "2026-09-03T12:00:00.000Z", id: "tkt-1" },
        ],
        id: "gst-faw",
        user_email: "faw@example.com",
        user_first_name: "Faw",
        user_name: "Faw Ali",
      },
      type: "guest.updated",
    });
    expect(parsed).toEqual({
      guest: {
        checkedInAt: Date.parse("2026-09-03T12:00:00.000Z"),
        email: "faw@example.com",
        firstName: "Faw",
        guestId: guestId("gst-faw"),
      },
      kind: "guest",
    });
  });

  it("falls back to the first word of user_name", () => {
    const parsed = parseLumaWebhook({
      data: {
        event_tickets: [
          { checked_in_at: "2026-09-03T12:01:00.000Z", id: "tkt-2" },
        ],
        id: "gst-2",
        user_email: "aishah@example.com",
        user_first_name: null,
        user_name: "Aishah Rahman",
      },
      type: "guest.updated",
    });
    expect(parsed.kind).toBe("guest");
    if (parsed.kind === "guest") {
      expect(parsed.guest.firstName).toBe("Aishah");
    }
  });

  it("treats a missing checked_in_at as not checked in", () => {
    const parsed = parseLumaWebhook({
      data: {
        event_tickets: [{ checked_in_at: null, id: "tkt-3" }],
        id: "gst-3",
        user_email: "ravi@example.com",
        user_first_name: "Ravi",
      },
      type: "guest.updated",
    });
    expect(parsed.kind).toBe("guest");
    if (parsed.kind === "guest") {
      expect(parsed.guest.checkedInAt).toBeNull();
    }
  });

  it("ignores other event types", () => {
    expect(
      parseLumaWebhook({ data: { id: "gst-x" }, type: "guest.registered" })
    ).toEqual({ kind: "ignored", reason: "unknown-type" });
  });
});
