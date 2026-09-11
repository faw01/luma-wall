import { describe, expect, it } from "vitest";
import { BRAND } from "../lib/persona";
import {
  actorBounds,
  gazeTowards,
  jitter,
  portraitPlacement,
  SCENES,
  sceneAt,
  sceneColor,
} from "../lib/scenes";
import { SHAPE_IDS } from "../lib/shapes.generated";

const HEX_COLOR = /^#[0-9A-F]{6}$/i;

describe("scenes", () => {
  it("has unique actor ids across all scenes", () => {
    const ids = SCENES.flatMap((s) => s.actors.map((a) => a.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps every bot whole on a 16:9 stage, below the HUD band", () => {
    for (const s of SCENES) {
      for (const a of s.actors) {
        const box = actorBounds(a);
        const label = `${s.id}/${a.id}`;
        expect(box.left, label).toBeGreaterThanOrEqual(0.02);
        expect(box.right, label).toBeLessThanOrEqual(0.98);
        expect(box.top, label).toBeGreaterThanOrEqual(0.25);
        expect(box.bottom, label).toBeLessThanOrEqual(0.985);
        expect(a.size).toBeGreaterThan(0.05);
        expect(SHAPE_IDS).toContain(a.shape);
        expect(BRAND[a.color]).toMatch(HEX_COLOR);
      }
    }
  });

  it("keeps bots out of the title and counter blocks", () => {
    const title = { bottom: 0.26, right: 0.47 };
    const counter = { bottom: 0.34, left: 0.74 };
    for (const s of SCENES) {
      for (const a of s.actors) {
        const box = actorBounds(a);
        const label = `${s.id}/${a.id}`;
        const underTitle = box.left < title.right && box.top < title.bottom;
        const underCounter =
          box.right > counter.left && box.top < counter.bottom;
        expect(underTitle, `${label} overlaps the title`).toBe(false);
        expect(underCounter, `${label} overlaps the counter`).toBe(false);
      }
    }
  });

  it("uses every body shape and most of the palette", () => {
    const shapes = new Set(SCENES.flatMap((s) => s.actors.map((a) => a.shape)));
    const colors = new Set(SCENES.flatMap((s) => s.actors.map((a) => a.color)));
    expect([...shapes].sort()).toEqual([...SHAPE_IDS].sort());
    expect(colors.size).toBeGreaterThanOrEqual(9);
  });

  it("wraps scene lookups in both directions", () => {
    expect(sceneAt(0).id).toBe(SCENES[0]?.id);
    expect(sceneAt(SCENES.length).id).toBe(SCENES[0]?.id);
    expect(sceneAt(-1).id).toBe(SCENES.at(-1)?.id);
  });

  it("recolors later slideshows using only visible production colors", () => {
    for (const scene of SCENES) {
      for (const actor of scene.actors) {
        expect(sceneColor(actor.color, 0)).toBe(actor.color);
        for (let round = 1; round < 10; round += 1) {
          const color = sceneColor(actor.color, round);
          expect(BRAND[color]).toBeDefined();
          expect(color).not.toBe("black");
        }
      }
    }
    expect(sceneColor("blue", 1)).not.toBe("blue");
  });

  it("retains distinct organic positions in portrait, with centered solo bots", () => {
    for (const scene of SCENES) {
      const slots = scene.actors.map((actor) =>
        portraitPlacement(actor, scene.actors.length)
      );
      expect(new Set(slots.map((p) => `${p.x}:${p.y}`)).size).toBe(
        slots.length
      );
      for (const slot of slots) {
        expect(slot.x).toBeGreaterThan(0);
        expect(slot.x).toBeLessThan(1);
        expect(slot.y).toBeGreaterThan(0);
        expect(slot.y).toBeLessThan(1);
      }
    }
  });
});

describe("gazeTowards", () => {
  it("looks nowhere without a target and clamps otherwise", () => {
    expect(gazeTowards({ x: 0.5, y: 0.5 }, null)).toEqual({ x: 0, y: 0 });
    expect(gazeTowards({ x: 0.1, y: 0.9 }, { x: 0.9, y: 0.1 })).toEqual({
      x: 1,
      y: -1,
    });
    const soft = gazeTowards({ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.5 });
    expect(soft.x).toBeCloseTo(0.18);
    expect(soft.y).toBe(0);
  });
});

describe("jitter", () => {
  it("is stable and within 0..1", () => {
    expect(jitter("peek-0")).toBe(jitter("peek-0"));
    for (const id of ["a", "huddle-3", "sphere-1"]) {
      expect(jitter(id)).toBeGreaterThanOrEqual(0);
      expect(jitter(id)).toBeLessThan(1);
    }
  });
});
