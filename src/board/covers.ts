import { COVER_IDS, type CoverId } from "./cycle";
import {
  shapeRadii,
  type PlacedBot,
  type ShapeId,
} from "./shapes";

/** Brand hex from bchewy/grokbot-wall. */
export const BOT_WHITE = "#ffffff";
export const BOT_BROWN = "#7b4b2a";
export const BOT_RED = "#e4232f";
export const BOT_ORANGE = "#ff5a00";
export const BOT_AMBER = "#ffa100";
export const BOT_GREEN = "#00a65a";
export const BOT_TEAL = "#00a88e";
export const BOT_BLUE = "#0b72e1";
export const BOT_PURPLE = "#8a4cf0";
export const BOT_MAGENTA = "#e5218c";
export const BOT_GREY = "#6e6e6e";
export const BOT_PINK = BOT_MAGENTA;
export const EYE_INK = "#050807";
export const CAP_INK = "#0a0a0c";

export type EyeKind = "rest" | "wide" | "none";

export type Actor = {
  shape: ShapeId;
  color: string;
  x: number;
  y: number;
  scale: number;
  rot?: number;
  eyes: EyeKind;
  cap?: boolean;
  tour?: boolean;
  radii?: number[];
};

export type Extra =
  | {
      kind: "capsule";
      color: string;
      x: number;
      y: number;
      w: number;
      h: number;
      tilt: number;
    }
  | {
      kind: "rect";
      color: string;
      x: number;
      y: number;
      w: number;
      h: number;
      rot?: number;
    }
  | {
      kind: "dot";
      color: string;
      x: number;
      y: number;
      r: number;
    };

export type CoverScene = {
  id: CoverId | "welcome";
  actors: Actor[];
  extras: Extra[];
};

export type SceneId = CoverId | "welcome";

/** Wall eye tilt: -0.62 rad, leaning like a backslash. */
const EYE_TILT = -0.62;

export function actorBot(actor: Actor): PlacedBot {
  return {
    radii: actor.radii ?? shapeRadii(actor.shape),
    x: actor.x,
    y: actor.y,
    scale: actor.scale,
    rot: actor.rot ?? 0,
    sx: 1,
    sy: 1,
  };
}

export function eyeCapsules(
  kind: EyeKind,
): Array<{ x: number; y: number; w: number; h: number; tilt: number }> {
  if (kind === "none") {
    return [];
  }
  if (kind === "wide") {
    return [
      { x: -0.22, y: -0.12, w: 0.14, h: 0.36, tilt: EYE_TILT },
      { x: 0.2, y: -0.16, w: 0.14, h: 0.36, tilt: EYE_TILT },
    ];
  }
  return [
    { x: -0.2, y: -0.14, w: 0.1, h: 0.27, tilt: EYE_TILT },
    { x: 0.18, y: -0.18, w: 0.1, h: 0.27, tilt: EYE_TILT },
  ];
}

function bot(
  shape: ShapeId,
  color: string,
  x: number,
  y: number,
  scale: number,
  eyes: EyeKind = "rest",
  extra: Partial<Actor> = {},
): Actor {
  return { shape, color, x, y, scale, eyes, ...extra };
}

function scene(id: SceneId, actors: Actor[], extras: Extra[] = []): CoverScene {
  return { id, actors, extras };
}

export function coverScene(id: SceneId): CoverScene {
  switch (id) {
    case "white-peek":
      return scene("white-peek", [
        bot("circle", BOT_WHITE, -0.88, 0.98, 1.18, "rest", { tour: true }),
      ], [
        { kind: "dot", color: BOT_TEAL, x: 0.08, y: 0.02, r: 0.055 },
        {
          kind: "capsule",
          color: BOT_TEAL,
          x: 0.22,
          y: -0.12,
          w: 0.07,
          h: 0.09,
          tilt: 0.6,
        },
      ]);
    case "huddle":
      return scene("huddle", [
        bot("egg", BOT_ORANGE, -0.5, 0.16, 0.38),
        bot("pill", BOT_BLUE, 0.5, 0.14, 0.36),
        bot("cloud", BOT_TEAL, -0.4, -0.4, 0.34),
        bot("triangle", BOT_MAGENTA, 0.4, -0.38, 0.34),
        bot("circle", BOT_WHITE, 0, 0.3, 0.44),
      ]);
    case "eyes-only":
      return scene("eyes-only", [], [
        {
          kind: "capsule",
          color: BOT_WHITE,
          x: -0.28,
          y: 0,
          w: 0.2,
          h: 0.7,
          tilt: EYE_TILT,
        },
        {
          kind: "capsule",
          color: BOT_WHITE,
          x: 0.28,
          y: 0,
          w: 0.2,
          h: 0.7,
          tilt: EYE_TILT,
        },
      ]);
    case "blue-mound":
      return scene("blue-mound", [
        bot("egg", BOT_BLUE, 0, 0.92, 1.28, "rest"),
      ]);
    case "orange-cloud":
      return scene("orange-cloud", [
        bot("cloud", BOT_ORANGE, 0.02, 0.78, 1.12, "rest"),
      ]);
    case "teal-from-top":
      return scene("teal-from-top", [
        bot("circle", BOT_TEAL, 0, -0.9, 1.28, "rest", { tour: true }),
      ]);
    case "yellow-cube":
      return scene("yellow-cube", [
        bot("squircle", BOT_AMBER, 0.58, -0.52, 0.82, "rest", { rot: 0.18 }),
      ]);
    case "pink-triangle":
      return scene("pink-triangle", [
        bot("triangle", BOT_MAGENTA, 0.02, 0.68, 1.05, "rest"),
      ]);
    case "scatter":
      return scene("scatter", [
        bot("drop", BOT_MAGENTA, 0.08, -0.42, 0.22),
        bot("hexagon", BOT_AMBER, 0.42, -0.18, 0.2),
        bot("pill", BOT_BLUE, 0.22, 0.02, 0.18),
        bot("egg", BOT_TEAL, 0.52, 0.22, 0.16),
        bot("circle", BOT_WHITE, -0.58, 0.7, 1.05),
      ]);
    case "graduation":
      return scene("graduation", [
        bot("circle", BOT_WHITE, -0.48, 0.58, 1.05, "rest", { cap: true }),
      ]);
    case "grid-2x2":
      return scene("grid-2x2", [
        bot("circle", BOT_WHITE, -0.48, -0.42, 0.4),
        bot("cloud", BOT_BLUE, 0.48, -0.4, 0.38),
        bot("triangle", BOT_MAGENTA, -0.48, 0.46, 0.4),
        bot("squircle", BOT_ORANGE, 0.48, 0.48, 0.38),
      ]);
    case "welcome":
      return scene("welcome", [
        bot("circle", BOT_WHITE, 0, 0.06, 0.92, "wide", { tour: true }),
      ]);
    default: {
      const _never: never = id;
      return _never;
    }
  }
}

export function allCoverScenes(): CoverScene[] {
  return COVER_IDS.map((id) => coverScene(id));
}
