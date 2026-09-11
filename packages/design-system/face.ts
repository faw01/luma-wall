import {
  BOT_SHAPES,
  EYE_POSES,
  type EyePair,
  type Point,
  type ShapeId,
} from "./shapes.generated";

export type Gaze = { x: number; y: number };
type Vector = readonly [number, number, number];
type Matrix = readonly [Vector, Vector, Vector];
const CENTER = 114.2705;
const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const transform = (matrix: Matrix, point: Vector): Vector => [
  dot(matrix[0], point),
  dot(matrix[1], point),
  dot(matrix[2], point),
];
const centerOf = (ring: readonly Point[]): Point =>
  ring.reduce<Point>(
    (sum, point) => [
      sum[0] + point[0] / ring.length,
      sum[1] + point[1] / ring.length,
    ],
    [0, 0]
  );

function rotation(turn: number, tilt: number, roll: number): Matrix {
  const radians = Math.PI / 180;
  const c = Math.cos(turn * radians),
    s = Math.sin(turn * radians);
  const ct = Math.cos(tilt * radians),
    st = Math.sin(tilt * radians);
  const cr = Math.cos(roll * radians),
    sr = Math.sin(roll * radians);
  return [
    [cr * c - sr * st * s, -sr * ct, cr * s + sr * st * c],
    [sr * c + cr * st * s, cr * ct, sr * s - cr * st * c],
    [-ct * s, st, ct * c],
  ];
}
export function eyePose(index: number): EyePair {
  return EYE_POSES[index] ?? EYE_POSES[0];
}

export function blendEyes(
  from: EyePair,
  to: EyePair,
  progress: number
): EyePair {
  const amount = clamp(progress, 0, 1);
  const blend = (a: readonly Point[], b: readonly Point[]) =>
    a.map<Point>((point, index) => {
      const target = b[index] ?? point;
      return [
        point[0] + (target[0] - point[0]) * amount,
        point[1] + (target[1] - point[1]) * amount,
      ];
    });
  return [blend(from[0], to[0]), blend(from[1], to[1])];
}

function spanAt(boundary: readonly Point[], y: number): Point {
  let left = Number.POSITIVE_INFINITY,
    right = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < boundary.length; i += 1) {
    const a = boundary[i],
      b = boundary[(i + 1) % boundary.length];
    if (a[1] <= y === b[1] <= y) {
      continue;
    }
    const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  return [left, right];
}

/** The app's spherical face projection and per-eye tangent frame, before SVG normalization. */
export function projectEyes(
  shapeId: ShapeId,
  pair: EyePair,
  gaze: Gaze,
  openness = 1
): EyePair {
  const shape = BOT_SHAPES[shapeId];
  const camera = rotation(
    clamp(gaze.x, -1, 1) * 28,
    clamp(gaze.y, -1, 1) * 22,
    clamp(gaze.x, -1, 1) * 7
  );
  const centers: readonly [Point, Point] = [
    centerOf(pair[0]),
    centerOf(pair[1]),
  ];
  const widths = pair.map((ring, index) =>
    Math.max(...ring.map((p) => Math.abs(p[0] - centers[index][0])))
  );
  const gap = Math.abs(centers[1][0] - centers[0][0]) * shape.face.sx * 1.18;
  const size = Math.min(
    0.86 * shape.eyeScale,
    clamp((gap - 4) / (widths[0] + widths[1]), 0.35, 2)
  );
  const top = Math.min(...shape.boundary.map((p) => p[1])) + 4;
  const bottom = Math.max(...shape.boundary.map((p) => p[1])) - 4;

  const project = (ring: readonly Point[], index: 0 | 1): Point[] => {
    const [cx, cy] = centers[index];
    // Artwork poses include their own gaze offsets. Center them before adding a new camera turn.
    const x =
      (index === 0 ? -0.27 : 0.27) +
      (index === 0 ? (shape.face.leftDX ?? 0) / CENTER : 0);
    const y = 0.04;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)) || 0.02;
    const projected = transform(camera, [x, y, z]);
    let up: Vector = [-y * x, 1 - y * y, -y * z];
    const length = Math.hypot(...up);
    up =
      length < 1e-6
        ? [0, 0, 1]
        : [up[0] / length, up[1] / length, up[2] / length];
    const across: Vector = [
      y * up[2] - z * up[1],
      z * up[0] - x * up[2],
      x * up[1] - y * up[0],
    ];
    const turnedUp = transform(camera, up),
      turnedAcross = transform(camera, across);
    const determinant = across[0] * -up[1] + up[0] * across[1] || 1e-6;
    const a =
      (turnedAcross[0] * -up[1] + turnedUp[0] * across[1]) / determinant;
    const b = (turnedAcross[1] * up[1] - turnedUp[1] * across[1]) / determinant;
    const c =
      (-turnedAcross[0] * up[0] + turnedUp[0] * across[0]) / determinant;
    const d = (turnedAcross[1] * up[0] - turnedUp[1] * across[0]) / determinant;
    const local = ring.map<Point>((point) => {
      const dx = (point[0] - cx) * size * 0.96;
      const dy = (point[1] - cy) * size * 0.92 * clamp(openness, 0.04, 1.12);
      return [a * dx + c * dy, b * dx + d * dy];
    });
    let px =
      CENTER + shape.face.x + projected[0] * CENTER * shape.face.sx * 1.18;
    let py = CENTER + shape.face.y - projected[1] * CENTER * shape.face.sy;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      py = clamp(
        py,
        top - Math.min(...local.map((p) => p[1])),
        bottom - Math.max(...local.map((p) => p[1]))
      );
      let left = Number.NEGATIVE_INFINITY,
        right = Number.POSITIVE_INFINITY;
      for (const [dx, dy] of local) {
        const span = spanAt(shape.boundary, py + dy);
        left = Math.max(left, span[0] + 3 - dx);
        right = Math.min(right, span[1] - 3 - dx);
      }
      if (left <= right) {
        px = clamp(px, left, right);
        break;
      }
      for (let i = 0; i < local.length; i += 1) {
        local[i] = [local[i][0] * 0.82, local[i][1] * 0.82];
      }
      py = (py + shape.frame.cy) / 2;
    }
    return local.map(([dx, dy]) => [
      (px + dx - shape.frame.cx) / shape.frame.half,
      (py + dy - shape.frame.cy) / shape.frame.half,
    ]);
  };
  return [project(pair[0], 0), project(pair[1], 1)];
}

export function eyePath(ring: readonly Point[]): string {
  return `M${ring.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`).join("L")}Z`;
}
