import { easeOutBack } from "./shapes";

export const HOLD_MS = 5_000;
export const MORPH_MS = 1_300;

export const COVER_IDS = [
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
] as const;

export type CoverId = (typeof COVER_IDS)[number];

export type CyclePhase = "hold" | "morph";

export type CycleFrame = {
  index: number;
  nextIndex: number;
  from: CoverId;
  to: CoverId;
  mix: number;
  phase: CyclePhase;
};

export { easeOutBack };

export function wrapTime(nowMs: number, totalMs: number): number {
  if (totalMs <= 0) {
    return 0;
  }
  return ((nowMs % totalMs) + totalMs) % totalMs;
}

export function cyclePeriodMs(
  holdMs: number = HOLD_MS,
  morphMs: number = MORPH_MS,
): number {
  return holdMs + morphMs;
}

export function cycleAt(
  nowMs: number,
  options: {
    holdMs?: number;
    morphMs?: number;
    order?: readonly CoverId[];
  } = {},
): CycleFrame {
  const holdMs = options.holdMs ?? HOLD_MS;
  const morphMs = options.morphMs ?? MORPH_MS;
  const order = options.order ?? COVER_IDS;
  const count = order.length;
  const first = order[0];
  if (count === 0 || first === undefined) {
    throw new Error("Cover cycle order is empty");
  }

  const period = cyclePeriodMs(holdMs, morphMs);
  const total = period * count;
  const t = wrapTime(nowMs, total);
  const index = Math.min(count - 1, Math.floor(t / period));
  const local = t - index * period;
  const nextIndex = (index + 1) % count;
  const from = order[index] ?? first;
  const to = order[nextIndex] ?? first;

  if (local < holdMs || morphMs <= 0) {
    return { index, nextIndex, from, to: from, mix: 0, phase: "hold" };
  }

  const mix = easeOutBack((local - holdMs) / morphMs);
  return { index, nextIndex, from, to, mix, phase: "morph" };
}
