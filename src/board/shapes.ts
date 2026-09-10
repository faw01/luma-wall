export const PROFILE_SAMPLES = 64;
export const TAU = Math.PI * 2;
export const SHAPE_HOLD_MS = 2_000;
export const SHAPE_MORPH_MS = 1_300;

/** Wall STYLES names from bchewy/grokbot-wall. */
export const SHAPE_IDS = [
  "circle",
  "egg",
  "squircle",
  "pill",
  "triangle",
  "hexagon",
  "cloud",
  "drop",
] as const;

export type ShapeId = (typeof SHAPE_IDS)[number];

/** Shipped 0.18 persona marks from b-nnett/grok-bot-0.18-reconstructed. */
export const SHIPPED_SHAPE_IDS = [
  "blob",
  "pebble",
  "squircle",
  "tablet",
  "wedge",
  "hex",
  "cloud",
  "teardrop",
] as const;

export type ShippedShapeId = (typeof SHIPPED_SHAPE_IDS)[number];

export const WALL_TO_SHIPPED: Record<ShapeId, ShippedShapeId> = {
  circle: "blob",
  egg: "pebble",
  squircle: "squircle",
  pill: "tablet",
  triangle: "wedge",
  hexagon: "hex",
  cloud: "cloud",
  drop: "teardrop",
};

export const SHIPPED_TO_WALL: Record<ShippedShapeId, ShapeId> = {
  blob: "circle",
  pebble: "egg",
  squircle: "squircle",
  tablet: "pill",
  wedge: "triangle",
  hex: "hexagon",
  cloud: "cloud",
  teardrop: "drop",
};

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, lo = 0, hi = 1): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Wall morph curve: 1 + 2.7(k-1)^3 + 1.7(k-1)^2 */
export function easeOutBack(k: number): number {
  const t = k < 0 ? 0 : k > 1 ? 1 : k;
  const d = t - 1;
  return 1 + 2.7 * d ** 3 + 1.7 * d ** 2;
}

export function wrapTime(nowMs: number, totalMs: number): number {
  if (totalMs <= 0) {
    return 0;
  }
  return ((nowMs % totalMs) + totalMs) % totalMs;
}

export function radiusAtAngle(radii: number[], angle: number): number {
  const n = radii.length;
  const t = ((((angle / TAU) % 1) + 1) % 1) * n;
  const i = Math.floor(t);
  return lerp(radii[i % n] ?? 1, radii[(i + 1) % n] ?? 1, t - i);
}

export function blendRadii(a: number[], b: number[], t: number): number[] {
  const n = Math.max(a.length, b.length, PROFILE_SAMPLES);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = lerp(a[i] ?? 1, b[i] ?? 1, t);
  }
  return out;
}

type Sdf = (x: number, y: number) => number;

function sdRoundedBox(x: number, y: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(x) - bx + r;
  const qy = Math.abs(y) - by + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

function sdEqTriangle(x: number, y: number, r: number): number {
  const k = Math.sqrt(3);
  let px = Math.abs(x) - r;
  let py = y + r / k;
  if (px + k * py > 0) {
    const nx = (px - k * py) / 2;
    const ny = (-k * px - py) / 2;
    px = nx;
    py = ny;
  }
  px -= clamp(px, -2 * r, 0);
  return -Math.hypot(px, py) * Math.sign(py);
}

function sdHexagon(x: number, y: number, r: number): number {
  const kx = -0.866025404;
  const ky = 0.5;
  const kz = 0.577350269;
  let px = Math.abs(x);
  let py = Math.abs(y);
  const d = 2 * Math.min(kx * px + ky * py, 0);
  px -= d * kx;
  py -= d * ky;
  px -= clamp(px, -kz * r, kz * r);
  py -= r;
  return Math.hypot(px, py) * Math.sign(py);
}

function sdIsoTriangle(px: number, py: number, qx: number, qy: number): number {
  const ax0 = Math.abs(px);
  const t1 = clamp((ax0 * qx + py * qy) / (qx * qx + qy * qy), 0, 1);
  const ax = ax0 - qx * t1;
  const ay = py - qy * t1;
  const t2 = clamp(ax0 / qx, 0, 1);
  const bx = ax0 - qx * t2;
  const by = py - qy;
  const sgn = -Math.sign(qy);
  const d1 = Math.min(ax * ax + ay * ay, bx * bx + by * by);
  const d2 = Math.min(sgn * (ax0 * qy - py * qx), sgn * (py - qy));
  return -Math.sqrt(d1) * Math.sign(d2);
}

const CLOUD: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0.72],
  [0.5, 0.15, 0.56],
  [-0.5, 0.12, 0.56],
  [0.05, 0.5, 0.56],
  [-0.3, -0.4, 0.55],
  [0.35, -0.38, 0.55],
];

/** Wall implicit silhouettes: <0 inside. */
const SD: Record<ShapeId, Sdf> = {
  circle: (x, y) => Math.hypot(x, y) - 1,
  egg: (x, y) => {
    const c = Math.cos(0.3);
    const sn = Math.sin(0.3);
    const px = x * c + y * sn;
    const py = -x * sn + y * c;
    return Math.hypot(px / (1.08 * (1 - 0.12 * py)), py / 0.9) - 1;
  },
  squircle: (x, y) => sdRoundedBox(x, y, 0.92, 0.92, 0.42),
  pill: (x, y) => sdRoundedBox(x, y, 1.14, 0.7, 0.66),
  triangle: (x, y) => sdEqTriangle(x, y - 0.1, 0.74) - 0.22,
  hexagon: (x, y) => sdHexagon(y, x, 0.8) - 0.13,
  cloud: (x, y) => {
    let d = Infinity;
    for (const [cx, cy, r] of CLOUD) {
      d = Math.min(d, Math.hypot(x - cx, y - cy) - r);
    }
    return d;
  },
  drop: (x, y) =>
    Math.min(Math.hypot(x, y + 0.15) - 0.75, sdIsoTriangle(x, 1.05 - y, 0.574, 0.718)) - 0.09,
};

function polarRadius(sdf: Sdf, ux: number, uy: number): number {
  let lo = 0.05;
  let hi = 2.2;
  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (sdf(ux * mid, uy * mid) < 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

function profileFromSdf(sdf: Sdf): number[] {
  const radii = new Array<number>(PROFILE_SAMPLES);
  for (let i = 0; i < PROFILE_SAMPLES; i += 1) {
    const a = (i / PROFILE_SAMPLES) * TAU;
    radii[i] = polarRadius(sdf, Math.cos(a), Math.sin(a));
  }
  return radii;
}

const SHAPE_RADII: Record<ShapeId, number[]> = {
  circle: profileFromSdf(SD.circle),
  egg: profileFromSdf(SD.egg),
  squircle: profileFromSdf(SD.squircle),
  pill: profileFromSdf(SD.pill),
  triangle: profileFromSdf(SD.triangle),
  hexagon: profileFromSdf(SD.hexagon),
  cloud: profileFromSdf(SD.cloud),
  drop: profileFromSdf(SD.drop),
};

export function shapeRadii(id: ShapeId): number[] {
  return SHAPE_RADII[id];
}

export type ShapeTourFrame = {
  from: ShapeId;
  to: ShapeId;
  mix: number;
  phase: "hold" | "morph";
  radii: number[];
};

export function shapeTourAt(nowMs: number): ShapeTourFrame {
  const period = SHAPE_HOLD_MS + SHAPE_MORPH_MS;
  const total = period * SHAPE_IDS.length;
  const t = wrapTime(nowMs, total);
  const index = Math.min(SHAPE_IDS.length - 1, Math.floor(t / period));
  const local = t - index * period;
  const from = SHAPE_IDS[index] ?? "circle";
  const nextIndex = (index + 1) % SHAPE_IDS.length;
  const to = SHAPE_IDS[nextIndex] ?? "circle";
  if (local < SHAPE_HOLD_MS) {
    return { from, to: from, mix: 0, phase: "hold", radii: shapeRadii(from) };
  }
  const mix = easeOutBack((local - SHAPE_HOLD_MS) / SHAPE_MORPH_MS);
  return {
    from,
    to,
    mix,
    phase: "morph",
    radii: blendRadii(shapeRadii(from), shapeRadii(to), mix),
  };
}

export type PlacedBot = {
  radii: number[];
  x: number;
  y: number;
  scale: number;
  rot: number;
  sx: number;
  sy: number;
};

export function bodyCoverage(px: number, py: number, bot: PlacedBot): number {
  const lx = (px - bot.x) / bot.scale;
  const ly = (py - bot.y) / bot.scale;
  const cr = Math.cos(bot.rot);
  const sr = Math.sin(bot.rot);
  const wx = (lx * cr + ly * sr) / bot.sx;
  const wy = (-lx * sr + ly * cr) / bot.sy;
  const r = Math.hypot(wx, wy);
  if (r < 1e-6) {
    return 1;
  }
  const theta = Math.atan2(-wy, wx);
  const edge = radiusAtAngle(bot.radii, theta);
  if (r >= edge) {
    return 0;
  }
  return 1 - r / edge;
}

export function capsuleHit(
  px: number,
  py: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  tilt: number,
): boolean {
  const s = Math.sin(-tilt);
  const c = Math.cos(-tilt);
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const rad = Math.min(halfW, halfH);
  const extentX = Math.max(0, halfW - rad);
  const extentY = Math.max(0, halfH - rad);
  const qx = clamp(lx, -extentX, extentX);
  const qy = clamp(ly, -extentY, extentY);
  return Math.hypot(lx - qx, ly - qy) <= rad;
}

export function rectHit(
  px: number,
  py: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  tilt = 0,
): boolean {
  const s = Math.sin(-tilt);
  const c = Math.cos(-tilt);
  const dx = px - cx;
  const dy = py - cy;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= halfW && Math.abs(ly) <= halfH;
}
