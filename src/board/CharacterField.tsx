import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { COVER_IDS } from "./cycle";
import {
  FIELD_COLS,
  FIELD_ROWS,
  activeCover,
  activeShape,
  cellAt,
} from "./field";

type CharacterFieldProps = {
  flash?: boolean;
};

function paintSpans(
  spans: NodeListOf<HTMLSpanElement>,
  nowMs: number,
  flash: boolean,
  lastCh: string[],
  lastColor: string[],
): void {
  let i = 0;
  for (let row = 0; row < FIELD_ROWS; row += 1) {
    for (let col = 0; col < FIELD_COLS; col += 1) {
      const cell = cellAt(col, row, FIELD_COLS, FIELD_ROWS, nowMs, { flash });
      const span = spans[i];
      if (span && lastCh[i] !== cell.ch) {
        span.textContent = cell.ch;
        lastCh[i] = cell.ch;
      }
      if (span && lastColor[i] !== cell.color) {
        span.style.color = cell.color;
        lastColor[i] = cell.color;
      }
      i += 1;
    }
  }
}

export function CharacterField({ flash = false }: CharacterFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef(flash);
  flashRef.current = flash;

  const cells = useMemo(() => {
    const nodes: ReactNode[] = [];
    for (let row = 0; row < FIELD_ROWS; row += 1) {
      for (let col = 0; col < FIELD_COLS; col += 1) {
        const cell = cellAt(col, row, FIELD_COLS, FIELD_ROWS, 0);
        nodes.push(
          <span key={`${row}-${col}`} style={{ color: cell.color }}>
            {cell.ch}
          </span>,
        );
      }
    }
    return nodes;
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const spans = root.querySelectorAll("span");
    const lastCh = new Array<string>(FIELD_COLS * FIELD_ROWS).fill("");
    const lastColor = new Array<string>(FIELD_COLS * FIELD_ROWS).fill("");
    const start = performance.now();
    let raf = 0;
    let lastPaint = 0;

    const tick = (now: number) => {
      const t = now - start;
      const flashNow = flashRef.current;
      const info = activeCover(t, flashNow);
      const shape = activeShape(t, flashNow);
      const minDt = info.phase === "hold" && shape.phase === "hold" ? 90 : 40;
      if (lastPaint !== 0 && now - lastPaint < minDt) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      lastPaint = now;
      paintSpans(spans, t, flashNow, lastCh, lastColor);
      root.dataset.cover = info.cover;
      root.dataset.phase = info.phase;
      root.dataset.from = info.from;
      root.dataset.to = info.to;
      root.dataset.shape = shape.mix > 0.5 ? shape.to : shape.from;
      root.dataset.shapeFrom = shape.from;
      root.dataset.shapeTo = shape.to;
      root.dataset.shapePhase = shape.phase;
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const first = COVER_IDS[0] ?? "white-peek";

  return (
    <div
      ref={rootRef}
      className="char-grid"
      aria-hidden="true"
      data-cover={first}
      data-phase="hold"
      data-from={first}
      data-to={first}
      data-shape="circle"
      data-shape-from="circle"
      data-shape-to="circle"
      data-shape-phase="hold"
      style={{
        gridTemplateColumns: `repeat(${FIELD_COLS}, 1fr)`,
        gridTemplateRows: `repeat(${FIELD_ROWS}, 1fr)`,
      }}
    >
      {cells}
    </div>
  );
}
