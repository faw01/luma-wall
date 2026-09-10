export type Cell = { ch: string; color: string };

const BODY = " .:-=+*#%@";
const GRID = "il!|:;";

function shade(t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const idx = Math.min(BODY.length - 1, Math.floor(clamped * (BODY.length - 1)));
  return BODY[idx] ?? " ";
}

function mix(a: string, b: string, t: number): string {
  const parse = (hex: string): [number, number, number] => {
    const n = Number.parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r} ${g} ${bl})`;
}

function ellipse(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return dx * dx + dy * dy;
}

export function cellAt(
  col: number,
  row: number,
  cols: number,
  rows: number,
  time: number,
): Cell {
  const aspect = (cols / rows) * 0.52;
  const x = ((col + 0.5) / cols - 0.5) * 2 * aspect;
  const y = ((row + 0.5) / rows - 0.5) * 2;
  const radius = 0.78;
  const r = Math.hypot(x, y);
  const pulse = 0.5 + 0.5 * Math.sin(time * 0.0006);

  if (r > radius + 0.035) {
    const g = GRID[(col * 3 + row * 7) % GRID.length] ?? "i";
    const scan = 0.45 + 0.35 * Math.sin(row * 0.35 + time * 0.003);
    const drift = 0.2 * Math.sin(col * 0.2 + time * 0.001);
    return { ch: g, color: mix("#145c4e", "#3ee6c8", scan + drift) };
  }

  if (r > radius) {
    return { ch: "@", color: mix("#1aa38c", "#7ffff0", pulse) };
  }

  const z = Math.sqrt(Math.max(0, radius * radius - r * r));
  const nx = x / radius;
  const ny = y / radius;
  const nz = z / radius;
  const light =
    nx * -0.28 + ny * -0.48 + nz * 0.82 + 0.08 * Math.sin(time * 0.0008);

  const leftEye = ellipse(x, y, -0.2, -0.1, 0.11, 0.175);
  const rightEye = ellipse(x, y, 0.2, -0.1, 0.11, 0.175);
  if (leftEye < 1 || rightEye < 1) {
    const glintL = ellipse(x, y, -0.155, -0.16, 0.028, 0.03);
    const glintR = ellipse(x, y, 0.245, -0.16, 0.028, 0.03);
    if (glintL < 1 || glintR < 1) {
      return { ch: "@", color: "#7ffff0" };
    }
    return { ch: "#", color: "#050807" };
  }

  const mouth = ellipse(x, y + 0.02, 0, 0.28, 0.16, 0.045);
  if (mouth < 1 && y > 0.24) {
    return { ch: "=", color: mix("#14b8a6", "#5ff5dd", pulse) };
  }


  const tone = Math.min(1, Math.max(0, light));
  const color = mix("#9fb8ae", "#f8fffc", tone);
  return { ch: shade(0.35 + tone * 0.65), color };
}

