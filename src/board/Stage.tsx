"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { Bot } from "./Bot";
import { BRAND } from "./persona";
import { SCENES, SCENE_HOLD_MS, gazeTowards, jitter, portraitPlacement, sceneAt, sceneColor, type Actor } from "./scenes";
import { useBlink } from "./useBlink";
import { usePersonality } from "./usePersonality";

export type StagePoint = { x: number; y: number };

type StageProps = {
  /** Where every bot should look. Null allows occasional independent glances. */
  attention: StagePoint | null;
  /** Fades the ambient cast back while a welcome card is up. */
  dimmed: boolean;
};

const ENTER_EASE = [0.23, 1, 0.32, 1] as const;

function ActorView({
  actor,
  index,
  count,
  round,
  target,
  reduced,
}: {
  actor: Actor;
  index: number;
  count: number;
  round: number;
  target: StagePoint | null;
  reduced: boolean;
}) {
  const seed = jitter(actor.id);
  const eyesOpen = useBlink(seed, !reduced);
  const personality = usePersonality(seed, !reduced && target === null);
  const gaze = target ? gazeTowards(actor, target) : personality.gaze;
  const portrait = portraitPlacement(actor, count);
  const style: CSSProperties & Record<`--${string}`, string | number> = {
    "--wide-x": `${actor.x * 100}%`,
    "--wide-y": `${actor.y * 100}%`,
    "--wide-side": `min(${actor.size * 100}cqh, ${actor.size * 56.25}cqw)`,
    "--portrait-x": `${portrait.x * 100}%`,
    "--portrait-y": `${portrait.y * 100}%`,
    "--portrait-side": portrait.side,
    zIndex: index + 1,
  };

  return (
    <m.div
      className="actor"
      style={style}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: "6vh" }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
        transition: reduced
          ? { duration: 0.3, ease: ENTER_EASE }
          : { type: "spring", duration: 0.9, bounce: 0.24, delay: 0.14 + index * 0.09 },
      }}
      exit={{
        opacity: 0,
        scale: reduced ? 1 : 0.96,
        y: reduced ? 0 : "-2vh",
        transition: { duration: 0.22, ease: ENTER_EASE, delay: index * 0.04 },
      }}
    >
      <m.div className="actor-attitude" animate={{ rotate: reduced ? 0 : personality.tilt, y: reduced ? 0 : personality.lift }} transition={{ type: "spring", stiffness: 80, damping: 18 }}>
      <div
        className="actor-idle"
        style={{
          ["--rot" as string]: `${actor.rotate ?? 0}deg`,
          ["--bob-dur" as string]: `${10 + seed * 3}s`,
          ["--bob-delay" as string]: `${-seed * 9}s`,
        }}
      >
        <Bot shape={actor.shape} fill={BRAND[sceneColor(actor.color, round)]} gaze={gaze} expression={personality.expression} eyesOpen={eyesOpen} />
      </div>
      </m.div>
    </m.div>
  );
}

/** A scene link selects the opening slide; the slideshow always continues. */
function startingSceneIndex(): number {
  const wanted = new URLSearchParams(window.location.search).get("scene");
  if (!wanted) {
    return 0;
  }
  const index = SCENES.findIndex((s) => s.id === wanted);
  return index === -1 ? 0 : index;
}

export function Stage({ attention, dimmed }: StageProps) {
  const reduced = useReducedMotion() ?? false;
  const [index, setIndex] = useState<number | null>(null);
  const target = attention;

  useLayoutEffect(() => {
    setIndex(startingSceneIndex());
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i ?? 0) + 1);
    }, SCENE_HOLD_MS);
    return () => window.clearInterval(id);
  }, []);

  const scene = index === null ? null : sceneAt(index);
  const round = Math.floor((index ?? 0) / SCENES.length);

  return (
    <div className="stage" data-scene={scene?.id ?? ""} data-dimmed={dimmed ? "true" : "false"} aria-hidden="true">
      <AnimatePresence mode="sync" initial={true}>
        {scene
          ? scene.actors.map((actor, i) => (
              <ActorView key={actor.id} actor={actor} index={i} count={scene.actors.length} round={round} target={target} reduced={reduced} />
            ))
          : null}
      </AnimatePresence>
    </div>
  );
}
