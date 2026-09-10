import { describe, expect, it } from "vitest";
import {
  COVER_IDS,
  HOLD_MS,
  MORPH_MS,
  cycleAt,
  cyclePeriodMs,
  easeOutBack,
} from "./cycle";

describe("cover cycle", () => {
  const period = cyclePeriodMs();

  it("holds the official left-to-right cover order and loops", () => {
    expect(COVER_IDS).toEqual([
      "white-peek",
      "huddle",
      "eyes-only",
      "blue-mound",
      "orange-cloud",
      "teal-from-top",
      "yellow-cube",
      "pink-triangle",
      "scatter",
      "graduation",
      "grid-2x2",
    ]);
    expect(COVER_IDS).toHaveLength(11);
  });

  it("starts on white-peek and holds for 5s", () => {
    const start = cycleAt(0);
    expect(start.phase).toBe("hold");
    expect(start.from).toBe("white-peek");
    expect(start.to).toBe("white-peek");
    expect(start.mix).toBe(0);
    expect(start.index).toBe(0);

    const lateHold = cycleAt(HOLD_MS - 1);
    expect(lateHold.phase).toBe("hold");
    expect(lateHold.from).toBe("white-peek");
    expect(lateHold.mix).toBe(0);
  });

  it("morphs to the next cover with the wall easeOutBack", () => {
    const begin = cycleAt(HOLD_MS);
    expect(begin.phase).toBe("morph");
    expect(begin.from).toBe("white-peek");
    expect(begin.to).toBe("huddle");
    expect(begin.mix).toBeCloseTo(0, 5);

    const mid = cycleAt(HOLD_MS + MORPH_MS * 0.5);
    expect(mid.phase).toBe("morph");
    expect(mid.mix).toBeCloseTo(easeOutBack(0.5), 5);
    expect(mid.mix).toBeGreaterThan(1);

    const end = cycleAt(HOLD_MS + MORPH_MS - 0.001);
    expect(end.phase).toBe("morph");
    expect(end.mix).toBeGreaterThan(0.99);
  });

  it("lands on the next cover after the morph", () => {
    const next = cycleAt(period);
    expect(next.phase).toBe("hold");
    expect(next.from).toBe("huddle");
    expect(next.index).toBe(1);
    expect(next.mix).toBe(0);
  });

  it("walks every official cover then loops to white-peek", () => {
    const seen = COVER_IDS.map((_, i) => cycleAt(i * period + 10).from);
    expect(seen).toEqual([...COVER_IDS]);

    const looped = cycleAt(period * COVER_IDS.length + 25);
    expect(looped.from).toBe("white-peek");
    expect(looped.phase).toBe("hold");
    expect(looped.index).toBe(0);
  });

  it("wraps negative time and accepts a custom order", () => {
    const wrapped = cycleAt(-10);
    expect(wrapped.from).toBe("grid-2x2");

    const custom = cycleAt(0, {
      holdMs: 1000,
      morphMs: 200,
      order: ["pink-triangle", "blue-mound"],
    });
    expect(custom.from).toBe("pink-triangle");
    expect(cycleAt(1200, { holdMs: 1000, morphMs: 200, order: ["pink-triangle", "blue-mound"] }).to).toBe(
      "blue-mound",
    );
  });
});
