import type { Gaze } from "./face";

const LOOKS: readonly Gaze[] = [
  { x: -0.42, y: 0.06 }, { x: 0.1, y: -0.35 }, { x: 0.42, y: -0.08 },
  { x: -0.08, y: 0.35 }, { x: -0.3, y: -0.25 }, { x: 0.3, y: 0.25 },
];
const REST: Gaze = { x: 0, y: 0 };
const EXPRESSIONS = [0, 8, 1, 3, 21, 2];

export function personalityAt(seed: number, step: number) {
  const index = Math.floor(seed * 997);
  const cycle = Math.floor(step / 2);
  const glancing = step % 2 === 1;
  const gaze = glancing ? LOOKS[(index + cycle) % LOOKS.length] ?? REST : REST;
  return {
    gaze,
    expression: EXPRESSIONS[(index + Math.floor(cycle / 2)) % EXPRESSIONS.length] ?? 0,
    tilt: gaze.x * 2,
    lift: -Math.abs(gaze.y),
    hold: glancing
      ? 1_800 + ((index * 37 + cycle * 131) % 1_200)
      : 8_000 + ((index * 83 + cycle * 571) % 6_000),
  };
}
