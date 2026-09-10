import { describe, expect, it } from "vitest";
import { COVER_IDS } from "./cycle";
import { BOT_BLUE, BOT_PINK, BOT_TEAL, BOT_WHITE } from "./covers";
import {
  FIELD_COLS,
  FIELD_ROWS,
  activeCover,
  cellAt,
  coverPalette,
  isFieldCell,
  rasterCell,
} from "./field";

function hexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function family(hex: string): string {
  const [r, g, b] = hexRgb(hex);
  if (r < 45 && g < 45 && b < 45) {
    return "ink";
  }
  if (r > 170 && g > 170 && b > 170) {
    return "white";
  }
  if (b > r + 12 && b > g) {
    return "blue";
  }
  if (g > r + 8 && b > r) {
    return "teal";
  }
  if (r > 140 && b > 70 && g < 130) {
    return "pink";
  }
  if (r > 140 && g > 50 && b < 90) {
    return "orange";
  }
  return "other";
}

function sample(id: (typeof COVER_IDS)[number] | "welcome") {
  const body: Array<{ col: number; row: number; color: string; ch: string }> = [];
  const ink: typeof body = [];
  for (let row = 0; row < FIELD_ROWS; row += 1) {
    for (let col = 0; col < FIELD_COLS; col += 1) {
      const cell = rasterCell(col, row, FIELD_COLS, FIELD_ROWS, id, 0);
      if (isFieldCell(cell)) {
        continue;
      }
      if (family(cell.color) === "ink") {
        ink.push({ col, row, ...cell });
      } else {
        body.push({ col, row, ...cell });
      }
    }
  }
  return { body, ink };
}

describe("Grok Bot character field", () => {
  it("keeps the screen center as field on the white peek, and fills the bottom-left", () => {
    const mid = rasterCell(56, 27, FIELD_COLS, FIELD_ROWS, "white-peek", 0);
    expect(isFieldCell(mid)).toBe(true);

    const peek = rasterCell(12, 50, FIELD_COLS, FIELD_ROWS, "white-peek", 0);
    expect(isFieldCell(peek)).toBe(false);
    expect(family(peek.color)).toBe("white");
  });

  it("punches black capsule eyes through the body", () => {
    const { body, ink } = sample("welcome");
    expect(body.length).toBeGreaterThan(80);
    expect(ink.length).toBeGreaterThan(8);
    const center = rasterCell(56, 27, FIELD_COLS, FIELD_ROWS, "welcome", 0);
    expect(isFieldCell(center)).toBe(false);
  });

  it("renders every official cover as a distinct silhouette, not one centered sphere", () => {
    const signatures = COVER_IDS.map((id) => {
      const { body, ink } = sample(id);
      expect(body.length + ink.length, id).toBeGreaterThan(40);
      return `${id}:${[...new Set(body.map((c) => family(c.color)))].sort().join(",")}`;
    });
    expect(new Set(signatures).size).toBe(COVER_IDS.length);
  });

  it("uses the official cover palette (skins, not random blobs)", () => {
    expect(coverPalette("blue-mound")).toContain(BOT_BLUE);
    expect(coverPalette("pink-triangle")).toContain(BOT_PINK);
    expect(coverPalette("teal-from-top")).toContain(BOT_TEAL);
    expect(coverPalette("huddle")).toEqual(
      expect.arrayContaining([BOT_WHITE, BOT_BLUE, BOT_PINK, BOT_TEAL]),
    );

    const huddle = sample("huddle");
    const families = new Set(huddle.body.map((c) => family(c.color)));
    expect(families.size).toBeGreaterThanOrEqual(3);

    const teal = rasterCell(56, 6, FIELD_COLS, FIELD_ROWS, "teal-from-top", 0);
    expect(family(teal.color)).toBe("teal");

    const eyes = sample("eyes-only");
    expect(eyes.body.some((c) => family(c.color) === "white")).toBe(true);
    expect(eyes.body.length).toBeLessThan(sample("welcome").body.length);
  });

  it("flashes a centered welcome bot, then the cycle resumes", () => {
    expect(activeCover(100).cover).toBe("white-peek");
    expect(activeCover(100, true).cover).toBe("welcome");
    expect(activeCover(100, true).phase).toBe("flash");

    const live = cellAt(56, 27, FIELD_COLS, FIELD_ROWS, 100, { flash: false });
    const flashed = cellAt(56, 27, FIELD_COLS, FIELD_ROWS, 100, { flash: true });
    expect(isFieldCell(live)).toBe(true);
    expect(isFieldCell(flashed)).toBe(false);
  });
});
