import { describe, expect, it } from "vitest";
import { BRAND, PERSONA_COLORS, personaFor } from "../lib/persona";
import { SHAPE_IDS } from "../lib/shapes.generated";

describe("personaFor", () => {
  it("is deterministic and case-insensitive", () => {
    expect(personaFor("Faw")).toEqual(personaFor("  faw "));
    expect(personaFor("gst-123")).toEqual(personaFor("gst-123"));
  });

  it("always returns a known shape and production hex", () => {
    const names = ["faw", "aishah", "ravi", "mei", "hafiz", "priya", "", "  "];
    for (const name of names) {
      const persona = personaFor(name);
      expect(SHAPE_IDS).toContain(persona.shape);
      expect(PERSONA_COLORS).toContain(persona.color);
      expect(persona.hex).toBe(BRAND[persona.color]);
    }
  });

  it("spreads guests across shapes and colours", () => {
    const seeds = Array.from({ length: 200 }, (_, i) => `guest-${i}`);
    const shapes = new Set(seeds.map((s) => personaFor(s).shape));
    const colors = new Set(seeds.map((s) => personaFor(s).color));
    expect(shapes.size).toBe(SHAPE_IDS.length);
    expect(colors.size).toBeGreaterThanOrEqual(PERSONA_COLORS.length - 1);
  });
});
