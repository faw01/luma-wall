import { describe, expect, it } from "vitest";
import {
  SHAPE_HOLD_MS,
  SHAPE_IDS,
  SHAPE_MORPH_MS,
  SHIPPED_SHAPE_IDS,
  WALL_TO_SHIPPED,
  blendRadii,
  bodyCoverage,
  easeOutBack,
  radiusAtAngle,
  shapeRadii,
  shapeTourAt,
} from "./shapes";

describe("official Grok Bot shapes", () => {
  it("exposes the wall's 8 STYLES ids, mapped 1:1 to shipped 0.18 names", () => {
    expect(SHAPE_IDS).toEqual([
      "circle",
      "egg",
      "squircle",
      "pill",
      "triangle",
      "hexagon",
      "cloud",
      "drop",
    ]);
    expect(SHIPPED_SHAPE_IDS).toEqual([
      "blob",
      "pebble",
      "squircle",
      "tablet",
      "wedge",
      "hex",
      "cloud",
      "teardrop",
    ]);
    expect(WALL_TO_SHIPPED).toEqual({
      circle: "blob",
      egg: "pebble",
      squircle: "squircle",
      pill: "tablet",
      triangle: "wedge",
      hexagon: "hex",
      cloud: "cloud",
      drop: "teardrop",
    });
  });

  it("builds a unit circle and a pointier triangle from the wall SDFs", () => {
    const circle = shapeRadii("circle");
    expect(circle).toHaveLength(64);
    expect(Math.max(...circle)).toBeCloseTo(1, 2);
    expect(bodyCoverage(0, 0, { radii: circle, x: 0, y: 0, scale: 1, rot: 0, sx: 1, sy: 1 })).toBeGreaterThan(0.9);
    expect(bodyCoverage(2, 0, { radii: circle, x: 0, y: 0, scale: 1, rot: 0, sx: 1, sy: 1 })).toBe(0);

    const triangle = shapeRadii("triangle");
    const up = radiusAtAngle(triangle, Math.PI / 2);
    const down = radiusAtAngle(triangle, -Math.PI / 2);
    expect(up).toBeGreaterThan(down);

    const pill = shapeRadii("pill");
    expect(radiusAtAngle(pill, 0)).toBeGreaterThan(radiusAtAngle(pill, Math.PI / 2));
  });

  it("morphs radii 0→1 with the wall easeOutBack (overshoot past 1 at mid)", () => {
    expect(easeOutBack(0)).toBeCloseTo(0, 5);
    expect(easeOutBack(1)).toBeCloseTo(1, 5);
    expect(easeOutBack(0.5)).toBeGreaterThan(1);

    const start = shapeTourAt(0);
    expect(start.phase).toBe("hold");
    expect(start.from).toBe("circle");
    expect(start.to).toBe("circle");
    expect(start.mix).toBe(0);

    const morphing = shapeTourAt(SHAPE_HOLD_MS + SHAPE_MORPH_MS * 0.5);
    expect(morphing.phase).toBe("morph");
    expect(morphing.from).toBe("circle");
    expect(morphing.to).toBe("egg");
    expect(morphing.mix).toBeCloseTo(easeOutBack(0.5), 5);
    expect(morphing.mix).toBeGreaterThan(1);

    const landed = shapeTourAt(SHAPE_HOLD_MS + SHAPE_MORPH_MS);
    expect(landed.phase).toBe("hold");
    expect(landed.from).toBe("egg");
    expect(landed.mix).toBe(0);

    const a = shapeRadii("circle");
    const b = shapeRadii("triangle");
    const mid = blendRadii(a, b, 0.5);
    expect(mid.some((r, i) => Math.abs(r - (a[i] ?? 0)) > 0.02)).toBe(true);
    expect(mid.some((r, i) => Math.abs(r - (b[i] ?? 0)) > 0.02)).toBe(true);
  });
});
