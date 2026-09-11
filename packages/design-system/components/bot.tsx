"use client";

import {
  type MotionValue,
  useAnimationFrame,
  useReducedMotion,
  useSpring,
} from "motion/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import {
  blendEyes,
  eyePath,
  eyePose,
  type Gaze,
  projectEyes,
} from "../lib/face";
import { BOT_SHAPES, type ShapeId } from "../lib/shapes.generated";

const STILL: Gaze = { x: 0, y: 0 };

type BotProps = {
  shape: ShapeId;
  fill: string;
  gaze?: Gaze;
  eyesOpen: MotionValue<number>;
  expression?: number;
  className?: string;
  style?: CSSProperties;
};

export function Bot({
  shape,
  fill,
  gaze = STILL,
  eyesOpen,
  expression = 0,
  className,
  style,
}: BotProps) {
  const reduced = useReducedMotion();
  const outline = BOT_SHAPES[shape];
  const paths = useRef<Array<SVGPathElement | null>>([]);
  const svg = useRef<SVGSVGElement>(null);
  const lookX = useSpring(gaze.x, { damping: 26, stiffness: 169 });
  const lookY = useSpring(gaze.y, { damping: 26, stiffness: 169 });
  const morph = useSpring(1, { damping: 16, restDelta: 0.001, stiffness: 64 });
  const current = useRef(eyePose(expression));
  const transition = useRef({ from: current.current, to: current.current });
  const lastDraw = useRef("");
  const [initial] = useState(() =>
    projectEyes(shape, eyePose(expression), gaze, 1)
  );

  useEffect(() => {
    if (reduced) {
      lookX.jump(gaze.x);
      lookY.jump(gaze.y);
    } else {
      lookX.set(gaze.x);
      lookY.set(gaze.y);
    }
  }, [gaze.x, gaze.y, reduced, lookX, lookY]);
  useEffect(() => {
    transition.current = { from: current.current, to: eyePose(expression) };
    lastDraw.current = "";
    morph.jump(reduced ? 1 : 0);
    morph.set(1);
  }, [expression, reduced, morph]);

  useAnimationFrame(() => {
    if (document.hidden) {
      return;
    }
    const direction = { x: lookX.get(), y: lookY.get() };
    const open = reduced ? 1 : eyesOpen.get();
    const signature = [
      shape,
      morph.get().toFixed(4),
      direction.x.toFixed(4),
      direction.y.toFixed(4),
      open.toFixed(4),
    ].join(":");
    if (signature === lastDraw.current) {
      return;
    }
    lastDraw.current = signature;
    current.current = blendEyes(
      transition.current.from,
      transition.current.to,
      morph.get()
    );
    const pair = projectEyes(shape, current.current, direction, open);
    pair.forEach((ring, index) => {
      paths.current[index]?.setAttribute("d", eyePath(ring));
    });
    svg.current?.setAttribute("data-gaze-x", direction.x.toFixed(3));
    svg.current?.setAttribute("data-gaze-y", direction.y.toFixed(3));
  });

  return (
    <svg
      aria-hidden="true"
      className={className}
      data-expression={expression}
      data-shape={shape}
      overflow="visible"
      ref={svg}
      style={style}
      viewBox="-1 -1 2 2"
    >
      <path d={outline.body} fill={fill} />
      {initial.map((ring, index) => (
        <path
          className="bot-eye"
          d={eyePath(ring)}
          fill="#000"
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-position items never reorder
          key={index}
          // biome-ignore lint/performance/noJsxPropsBind: ref callback keyed by index
          ref={(node) => {
            paths.current[index] = node;
          }}
        />
      ))}
    </svg>
  );
}
