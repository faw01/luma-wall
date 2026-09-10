import {
  BOT_AMBER,
  CAP_INK,
  EYE_INK,
  actorBot,
  coverScene,
  eyeCapsules,
  type Actor,
  type Extra,
  type SceneId,
} from "./covers";
import { COVER_IDS, cycleAt, type CoverId } from "./cycle";
import {
  blendRadii,
  bodyCoverage,
  capsuleHit,
  clamp,
  lerp,
  rectHit,
  shapeRadii,
  shapeTourAt,
  type PlacedBot,
  type ShapeId,
} from "./shapes";

export type Cell = { ch: string; color: string };

const RAMP = " .:-=+*#%@";
const FIELD = "iiiiiiill!!|;";

const COLS_DEFAULT = 112;
const ROWS_DEFAULT = 54;

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const u = clamp(t);
  return toHex(
    Math.round(ar + (br - ar) * u),
    Math.round(ag + (bg - ag) * u),
    Math.round(ab + (bb - ab) * u),
  );
}

function shade(t: number): string {
  const idx = Math.min(RAMP.length - 1, Math.floor(clamp(t) * (RAMP.length - 1)));
  return RAMP[idx] ?? " ";
}

function fieldChar(col: number, row: number): string {
  return FIELD[(col * 3 + row * 7) % FIELD.length] ?? "i";
}

export function cellUv(
  col: number,
  row: number,
  cols: number,
  rows: number,
): { x: number; y: number } {
  const aspect = (cols / rows) * 0.52;
  return {
    x: ((col + 0.5) / cols - 0.5) * 2 * aspect,
    y: ((row + 0.5) / rows - 0.5) * 2,
  };
}

function localOnBot(
  px: number,
  py: number,
  bot: PlacedBot,
): { lx: number; ly: number } {
  const ox = (px - bot.x) / bot.scale;
  const oy = (py - bot.y) / bot.scale;
  const cr = Math.cos(bot.rot);
  const sr = Math.sin(bot.rot);
  return {
    lx: (ox * cr + oy * sr) / bot.sx,
    ly: (-ox * sr + oy * cr) / bot.sy,
  };
}

function paintBody(depth: number, color: string, nx: number, ny: number): Cell {
  const light = clamp(0.28 + 0.72 * (nx * -0.32 + ny * -0.42 + depth * 0.85));
  const lit = mixHex(mixHex("#1a120e", color, 0.82), "#fffdf8", light * 0.42);
  return { ch: shade(0.4 + light * 0.6), color: lit };
}

function extraHit(px: number, py: number, extra: Extra): boolean {
  switch (extra.kind) {
    case "capsule":
      return capsuleHit(px, py, extra.x, extra.y, extra.w, extra.h, extra.tilt);
    case "rect":
      return rectHit(px, py, extra.x, extra.y, extra.w, extra.h, extra.rot ?? 0);
    case "dot":
      return Math.hypot(px - extra.x, py - extra.y) <= extra.r;
    default: {
      const _never: never = extra;
      return _never;
    }
  }
}

function capHit(lx: number, ly: number): "cap" | "tassel" | null {
  if (rectHit(lx, ly, 0.02, -0.92, 0.7, 0.08, 0.12)) {
    return "cap";
  }
  if (rectHit(lx, ly, 0, -1.08, 0.36, 0.16, 0.18)) {
    return "cap";
  }
  if (capsuleHit(lx, ly, 0.46, -0.62, 0.035, 0.28, 0.35)) {
    return "tassel";
  }
  if (Math.hypot(lx - 0.52, ly - 0.42) < 0.07) {
    return "tassel";
  }
  return null;
}

function paintActor(px: number, py: number, actor: Actor, lid: number): Cell | null {
  const bot = actorBot(actor);
  const depth = bodyCoverage(px, py, bot);
  const { lx, ly } = localOnBot(px, py, bot);

  if (actor.cap) {
    const brim = capHit(lx, ly);
    if (brim === "cap") {
      return { ch: "#", color: CAP_INK };
    }
    if (brim === "tassel") {
      return { ch: "@", color: BOT_AMBER };
    }
  }

  if (depth <= 0) {
    return null;
  }

  for (const eye of eyeCapsules(actor.eyes)) {
    const openH = eye.h * (0.08 + 0.92 * lid);
    if (capsuleHit(lx, ly, eye.x, eye.y, eye.w, openH, eye.tilt)) {
      return { ch: "#", color: EYE_INK };
    }
  }

  return paintBody(depth, actor.color, lx, ly);
}

function blinkLid(nowMs: number): number {
  const period = 2480;
  const dur = 160;
  const phase = ((nowMs % period) + period) % period;
  if (phase < period - dur) {
    return 1;
  }
  const k = (phase - (period - dur)) / dur;
  return k < 0.45 ? 1 - k / 0.45 : (k - 0.45) / 0.55;
}

export function resolveActor(actor: Actor, nowMs: number): Actor {
  if (!actor.tour) {
    return actor;
  }
  const tour = shapeTourAt(nowMs);
  return {
    ...actor,
    shape: tour.mix > 0.5 ? tour.to : tour.from,
    radii: tour.radii,
  };
}

function lerpActor(from: Actor, to: Actor, mix: number): Actor {
  const colorT = clamp(mix);
  return {
    shape: mix < 0.5 ? from.shape : to.shape,
    color: mixHex(from.color, to.color, colorT),
    x: lerp(from.x, to.x, mix),
    y: lerp(from.y, to.y, mix),
    scale: lerp(from.scale, to.scale, mix),
    rot: lerp(from.rot ?? 0, to.rot ?? 0, mix),
    eyes: mix < 0.5 ? from.eyes : to.eyes,
    cap: mix < 0.5 ? from.cap : to.cap,
    radii: blendRadii(
      from.radii ?? shapeRadii(from.shape),
      to.radii ?? shapeRadii(to.shape),
      mix,
    ),
  };
}

function morphActors(from: Actor[], to: Actor[], mix: number): Actor[] {
  const n = Math.max(from.length, to.length);
  const out: Actor[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = from[i];
    const b = to[i];
    if (a && b) {
      out.push(lerpActor(a, b, mix));
      continue;
    }
    if (b && mix > 0.2) {
      out.push({ ...b, scale: b.scale * clamp(mix) });
      continue;
    }
    if (a && mix < 0.8) {
      out.push({ ...a, scale: a.scale * (1 - clamp(mix)) });
    }
  }
  return out;
}

export function composedScene(
  sceneId: SceneId,
  nowMs: number,
): { actors: Actor[]; extras: Extra[]; shape: ShapeId } {
  const scene = coverScene(sceneId);
  const actors = scene.actors.map((actor) => resolveActor(actor, nowMs));
  const tour = shapeTourAt(nowMs);
  const primary = actors[0];
  return {
    actors,
    extras: scene.extras,
    shape: primary?.shape ?? tour.from,
  };
}

export function rasterActors(
  col: number,
  row: number,
  cols: number,
  rows: number,
  actors: Actor[],
  extras: Extra[],
  nowMs: number,
): Cell {
  const { x, y } = cellUv(col, row, cols, rows);
  const lid = blinkLid(nowMs);
  const scan = 0.35 + 0.4 * Math.sin(row * 0.32 + nowMs * 0.0024);
  const field: Cell = {
    ch: fieldChar(col, row),
    color: mixHex("#0a2f28", "#1c6b58", clamp(scan)),
  };

  let painted: Cell | null = null;
  for (const actor of actors) {
    const hit = paintActor(x, y, actor, lid);
    if (hit) {
      painted = hit;
    }
  }
  for (const extra of extras) {
    if (extraHit(x, y, extra)) {
      painted = { ch: extra.kind === "dot" ? "@" : shade(0.82), color: extra.color };
    }
  }
  return painted ?? field;
}

export function rasterCell(
  col: number,
  row: number,
  cols: number,
  rows: number,
  sceneId: SceneId,
  nowMs: number,
): Cell {
  const scene = composedScene(sceneId, nowMs);
  return rasterActors(col, row, cols, rows, scene.actors, scene.extras, nowMs);
}

export function isFieldCell(cell: Cell): boolean {
  return FIELD.includes(cell.ch) && !RAMP.slice(4).includes(cell.ch);
}

export function cellAt(
  col: number,
  row: number,
  cols: number = COLS_DEFAULT,
  rows: number = ROWS_DEFAULT,
  nowMs: number = 0,
  options: { flash?: boolean } = {},
): Cell {
  if (options.flash) {
    return rasterCell(col, row, cols, rows, "welcome", nowMs);
  }
  const frame = cycleAt(nowMs);
  if (frame.phase === "hold" || frame.mix <= 0) {
    return rasterCell(col, row, cols, rows, frame.from, nowMs);
  }
  const from = composedScene(frame.from, nowMs);
  const to = composedScene(frame.to, nowMs);
  const actors = morphActors(from.actors, to.actors, frame.mix);
  const extras = frame.mix < 0.5 ? from.extras : to.extras;
  return rasterActors(col, row, cols, rows, actors, extras, nowMs);
}

export function activeCover(
  nowMs: number,
  flash = false,
): { cover: SceneId; phase: "hold" | "morph" | "flash"; from: CoverId; to: CoverId } {
  if (flash) {
    const frame = cycleAt(nowMs);
    return { cover: "welcome", phase: "flash", from: frame.from, to: frame.to };
  }
  const frame = cycleAt(nowMs);
  const cover = frame.phase === "morph" && frame.mix > 0.5 ? frame.to : frame.from;
  return { cover, phase: frame.phase, from: frame.from, to: frame.to };
}

export function activeShape(nowMs: number, flash = false): {
  from: ShapeId;
  to: ShapeId;
  mix: number;
  phase: "hold" | "morph";
} {
  if (flash) {
    const tour = shapeTourAt(nowMs);
    return { from: tour.from, to: tour.to, mix: tour.mix, phase: tour.phase };
  }
  const frame = cycleAt(nowMs);
  if (frame.phase === "morph") {
    const from = composedScene(frame.from, nowMs).shape;
    const to = composedScene(frame.to, nowMs).shape;
    return { from, to, mix: frame.mix, phase: "morph" };
  }
  const tour = shapeTourAt(nowMs);
  const cover = coverScene(frame.from);
  const primary = cover.actors[0];
  if (primary?.tour) {
    return { from: tour.from, to: tour.to, mix: tour.mix, phase: tour.phase };
  }
  const shape = primary?.shape ?? "circle";
  return { from: shape, to: shape, mix: 0, phase: "hold" };
}

export function coverPalette(id: CoverId): string[] {
  const scene = coverScene(id);
  const colors = new Set<string>();
  for (const actor of scene.actors) {
    colors.add(actor.color.toLowerCase());
  }
  for (const extra of scene.extras) {
    colors.add(extra.color.toLowerCase());
  }
  return [...colors];
}

export { COVER_IDS, COLS_DEFAULT as FIELD_COLS, ROWS_DEFAULT as FIELD_ROWS };
