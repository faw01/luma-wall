"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import {
  type CSSProperties,
  memo,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { useBlink } from "../hooks/use-blink";
import { usePersonality } from "../hooks/use-personality";
import { BRAND } from "../lib/persona";
import {
  type Actor,
  gazeTowards,
  jitter,
  portraitPlacement,
  SCENE_HOLD_MS,
  SCENES,
  sceneAt,
  sceneColor,
} from "../lib/scenes";
import { Bot } from "./bot";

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
    "--portrait-side": portrait.side,
    "--portrait-x": `${portrait.x * 100}%`,
    "--portrait-y": `${portrait.y * 100}%`,
    "--wide-side": `min(${actor.size * 100}cqh, ${actor.size * 56.25}cqw)`,
    "--wide-x": `${actor.x * 100}%`,
    "--wide-y": `${actor.y * 100}%`,
    zIndex: index + 1,
  };

  return (
    <m.div
      animate={{
        opacity: 1,
        scale: 1,
        transition: reduced
          ? { duration: 0.3, ease: ENTER_EASE }
          : {
              bounce: 0.24,
              delay: 0.14 + index * 0.09,
              duration: 0.9,
              type: "spring",
            },
        y: 0,
      }}
      className="actor"
      exit={{
        opacity: 0,
        scale: reduced ? 1 : 0.96,
        transition: { delay: index * 0.04, duration: 0.22, ease: ENTER_EASE },
        y: reduced ? 0 : "-2vh",
      }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: "6vh" }}
      style={style}
    >
      <m.div
        animate={{
          rotate: reduced ? 0 : personality.tilt,
          y: reduced ? 0 : personality.lift,
        }}
        className="actor-attitude"
        transition={{ damping: 18, stiffness: 80, type: "spring" }}
      >
        <div
          className="actor-idle"
          style={{
            ["--rot" as string]: `${actor.rotate ?? 0}deg`,
            ["--bob-dur" as string]: `${10 + seed * 3}s`,
            ["--bob-delay" as string]: `${-seed * 9}s`,
          }}
        >
          <Bot
            expression={personality.expression}
            eyesOpen={eyesOpen}
            fill={BRAND[sceneColor(actor.color, round)]}
            gaze={gaze}
            shape={actor.shape}
          />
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

export const Stage = memo(function StageView({
  attention,
  dimmed,
}: StageProps) {
  const reduced = useReducedMotion() ?? false;
  const [index, setIndex] = useState<number | null>(null);
  const target = attention;

  useLayoutEffect(() => {
    setIndex(startingSceneIndex());
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setIndex((i) => (i ?? 0) + 1);
      }
    }, SCENE_HOLD_MS);
    return () => window.clearInterval(id);
  }, []);

  const scene = index === null ? null : sceneAt(index);
  const round = Math.floor((index ?? 0) / SCENES.length);

  return (
    <div
      aria-hidden="true"
      className="stage"
      data-dimmed={dimmed ? "true" : "false"}
      data-scene={scene?.id ?? ""}
    >
      <AnimatePresence initial={true} mode="sync">
        {scene
          ? scene.actors.map((actor, i) => (
              <ActorView
                actor={actor}
                count={scene.actors.length}
                index={i}
                key={actor.id}
                reduced={reduced}
                round={round}
                target={target}
              />
            ))
          : null}
      </AnimatePresence>
    </div>
  );
});
