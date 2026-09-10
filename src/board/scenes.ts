import { PERSONA_COLORS, type BrandColor } from "./persona";
import { BOT_SHAPES, type ShapeId } from "./shapes.generated";

/**
 * Ambient compositions for the wall. Each scene echoes one of the official
 * event-thumbnail layouts (huddle, peek from the bottom, hang from the top,
 * scatter, grid) and a few extra ones for palette breadth.
 *
 * Coordinates are fractions of the stage: `x` and `y` are the actor's centre
 * across the width and height; `size` is the longest side of the bot as a
 * fraction of the stage height. Every bot stays whole on a 16:9 stage; see
 * actorBounds and the scenes test.
 */
export type Actor = {
  id: string;
  shape: ShapeId;
  color: BrandColor;
  x: number;
  y: number;
  size: number;
  /** Degrees, clockwise. */
  rotate?: number;
};

export type Scene = {
  id: string;
  actors: Actor[];
};

/** How long a scene stays up before the next composition slides in. */
export const SCENE_HOLD_MS = 14_000;

function actor(
  scene: string,
  index: number,
  shape: ShapeId,
  color: BrandColor,
  x: number,
  y: number,
  size: number,
  rotate?: number,
): Actor {
  return {
    id: `${scene}-${index}`,
    shape,
    color,
    x,
    y,
    size,
    ...(rotate === undefined ? {} : { rotate }),
  };
}

function scene(id: string, ...actors: Array<Omit<Actor, "id">>): Scene {
  return {
    id,
    actors: actors.map((a, i) => actor(id, i, a.shape, a.color, a.x, a.y, a.size, a.rotate)),
  };
}

const bot = (
  shape: ShapeId,
  color: BrandColor,
  x: number,
  y: number,
  size: number,
  rotate?: number,
): Omit<Actor, "id"> => ({ shape, color, x, y, size, ...(rotate === undefined ? {} : { rotate }) });

export const SCENES: readonly Scene[] = [
  scene("spotlight", bot("circle", "white", 0.5, 0.64, 0.66)),
  scene(
    "duo",
    bot("circle", "orange", 0.36, 0.66, 0.56),
    bot("drop", "teal", 0.7, 0.62, 0.3, 8),
  ),
  scene(
    "huddle",
    bot("pebble", "orange", 0.41, 0.55, 0.38, -5),
    bot("cloud", "amber", 0.61, 0.54, 0.44, 4),
    bot("circle", "blue", 0.31, 0.72, 0.4),
    bot("squircle", "teal", 0.51, 0.75, 0.38),
    bot("triangle", "pink", 0.7, 0.72, 0.4),
  ),
  scene(
    "stickers",
    bot("circle", "blue", 0.4, 0.64, 0.48, -6),
    bot("pebble", "orange", 0.23, 0.42, 0.2, 8),
    bot("squircle", "teal", 0.7, 0.77, 0.31, -5),
    bot("pill", "red", 0.79, 0.52, 0.24, 9),
    bot("triangle", "pink", 0.58, 0.83, 0.24, -8),
    bot("hexagon", "purple", 0.6, 0.43, 0.22, 7),
    bot("cloud", "amber", 0.27, 0.85, 0.22, -4),
    bot("drop", "brown", 0.14, 0.66, 0.17, 8),
  ),
  scene("float", bot("squircle", "purple", 0.62, 0.6, 0.5, -6)),
  scene(
    "scatter",
    bot("circle", "white", 0.24, 0.66, 0.56),
    bot("triangle", "pink", 0.5, 0.42, 0.18, 8),
    bot("pebble", "green", 0.84, 0.74, 0.32),
    bot("drop", "amber", 0.64, 0.58, 0.22, -10),
    bot("squircle", "teal", 0.45, 0.8, 0.12, 15),
    bot("cloud", "blue", 0.78, 0.5, 0.28),
  ),
  scene("cloud", bot("cloud", "pink", 0.5, 0.66, 0.62)),
  scene("hex", bot("hexagon", "blue", 0.68, 0.64, 0.54, 10)),
  scene("pebble", bot("pebble", "teal", 0.5, 0.64, 0.64, -6)),
  scene("triangle", bot("triangle", "amber", 0.5, 0.66, 0.6)),
  scene(
    "quartet",
    bot("pebble", "red", 0.28, 0.68, 0.36),
    bot("hexagon", "purple", 0.5, 0.5, 0.32, 18),
    bot("cloud", "green", 0.72, 0.7, 0.38),
    bot("pill", "brown", 0.5, 0.86, 0.24, -4),
  ),
  scene("pill", bot("pill", "red", 0.5, 0.64, 0.65, -5)),
  scene(
    "sphere",
    bot("circle", "white", 0.5, 0.66, 0.62),
    bot("squircle", "teal", 0.76, 0.42, 0.1, -12),
  ),
  scene("drop", bot("drop", "purple", 0.5, 0.64, 0.63, 5)),
];

export function sceneColor(color: BrandColor, round: number): BrandColor {
  if (round === 0 || color === "white" || color === "black" || color === "grey") return color;
  const colors = PERSONA_COLORS.filter((entry) => entry !== "grey");
  const index = colors.findIndex((entry) => entry === color);
  return colors[(index + round * 2) % colors.length] ?? color;
}

export function portraitPlacement(actor: Actor, count: number) {
  if (count === 1) return { x: 0.5, y: 0.54, side: "min(86cqw, 86cqh)" };
  const scale = count > 2 ? 0.78 : 1;
  return {
    x: 0.5 + (actor.x - 0.5) * 1.15,
    y: ((actor.y - 0.25) / 0.75) * 0.85 + 0.06,
    side: `min(${actor.size * 100 * scale}cqw, ${actor.size * 115 * scale}cqh)`,
  };
}

/** Door displays are 16:9; bounds are checked against that. */
export const STAGE_ASPECT = 16 / 9;

export type Bounds = { left: number; right: number; top: number; bottom: number };

/** Axis-aligned box of an actor as stage fractions, ignoring its small tilt. */
export function actorBounds(actor: Actor, aspect = STAGE_ASPECT): Bounds {
  const shape = BOT_SHAPES[actor.shape];
  const halfH = (actor.size * shape.height) / 4;
  const halfW = (actor.size * shape.width) / 4 / aspect;
  return {
    left: actor.x - halfW,
    right: actor.x + halfW,
    top: actor.y - halfH,
    bottom: actor.y + halfH,
  };
}

export function sceneAt(index: number): Scene {
  const count = SCENES.length;
  const first = SCENES[0];
  if (!first) {
    throw new Error("no scenes defined");
  }
  return SCENES[((index % count) + count) % count] ?? first;
}

/** Direction from an actor's centre towards a point on the stage, clamped to -1..1 per axis. */
export function gazeTowards(
  actor: Pick<Actor, "x" | "y">,
  target: { x: number; y: number } | null,
): { x: number; y: number } {
  if (!target) {
    return { x: 0, y: 0 };
  }
  const clamp = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);
  return { x: clamp((target.x - actor.x) * 1.8), y: clamp((target.y - actor.y) * 1.8) };
}

/** Stable pseudo-random in 0..1 from a string, for per-actor idle timing. */
export function jitter(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}
