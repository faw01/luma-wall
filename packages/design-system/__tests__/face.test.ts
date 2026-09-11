import { describe, expect, it } from "vitest";
import { blendEyes, eyePose, projectEyes } from "../lib/face";
import { personalityAt } from "../lib/personality";
import {
  BOT_SHAPES,
  EYE_POSES,
  type Point,
  SHAPE_IDS,
} from "../lib/shapes.generated";

const midpoint = (points: readonly Point[]) =>
  points.reduce((sum, point) => sum + point[0] / points.length, 0);
function inside(point: Point, ring: readonly Point[]) {
  let result = false;
  for (let i = 0; i < ring.length; i += 1) {
    const j = i === 0 ? ring.length - 1 : i - 1;
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      result = !result;
    }
  }
  return result;
}

describe("native face projection", () => {
  it("only includes the eight confirmed sticker bodies with native eye contours", () => {
    expect(SHAPE_IDS).toEqual([
      "circle",
      "pebble",
      "squircle",
      "pill",
      "triangle",
      "hexagon",
      "cloud",
      "drop",
    ]);
    expect(EYE_POSES).toHaveLength(25);
    for (const pair of EYE_POSES) {
      expect(pair.map((ring) => ring.length)).toEqual([48, 48]);
    }
  });

  it("moves both eyes across the face when looking left and right", () => {
    const left = projectEyes("circle", eyePose(0), { x: -1, y: 0 });
    const right = projectEyes("circle", eyePose(0), { x: 1, y: 0 });
    expect(midpoint(right[0]) - midpoint(left[0])).toBeGreaterThan(0.35);
    expect(midpoint(right[1]) - midpoint(left[1])).toBeGreaterThan(0.35);
  });

  it("keeps every eye contour inside its body across expressions, directions and blinks", () => {
    for (const shapeId of SHAPE_IDS) {
      const shape = BOT_SHAPES[shapeId];
      for (const pair of EYE_POSES) {
        for (const gaze of [
          { x: -1, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: -1 },
          { x: 0, y: 1 },
          { x: 0, y: 0 },
        ]) {
          for (const open of [1, 0.05]) {
            for (const eye of projectEyes(shapeId, pair, gaze, open)) {
              for (const point of eye) {
                expect(point.every(Number.isFinite), shapeId).toBe(true);
                const original: Point = [
                  point[0] * shape.frame.half + shape.frame.cx,
                  point[1] * shape.frame.half + shape.frame.cy,
                ];
                expect(
                  inside(original, shape.boundary),
                  `${shapeId} gaze ${JSON.stringify(gaze)}`
                ).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it("morphs without snapping when a look changes mid-expression", () => {
    const halfway = blendEyes(eyePose(0), eyePose(3), 0.5);
    expect(blendEyes(halfway, eyePose(8), 0)).toEqual(halfway);
    expect(blendEyes(halfway, eyePose(8), 1)).toEqual(eyePose(8));
  });
});

it("rests most of the time with brief, restrained, independently timed glances", () => {
  for (const seed of [0.1, 0.5, 0.9]) {
    const looks = Array.from({ length: 24 }, (_, step) =>
      personalityAt(seed, step)
    );
    const restTime = looks
      .filter((p) => p.gaze.x === 0 && p.gaze.y === 0)
      .reduce((sum, p) => sum + p.hold, 0);
    expect(
      restTime / looks.reduce((sum, p) => sum + p.hold, 0)
    ).toBeGreaterThan(0.75);
    expect(looks.some((p) => p.gaze.x < -0.3)).toBe(true);
    expect(looks.some((p) => p.gaze.x > 0.3)).toBe(true);
    expect(looks.some((p) => p.gaze.y < -0.3)).toBe(true);
    expect(looks.some((p) => p.gaze.y > 0.3)).toBe(true);
    expect(
      looks.every(
        (p) => Math.abs(p.gaze.x) <= 0.45 && Math.abs(p.gaze.y) <= 0.45
      )
    ).toBe(true);
  }
  expect(personalityAt(0.1, 0).hold).not.toBe(personalityAt(0.9, 0).hold);
});
