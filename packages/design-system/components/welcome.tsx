"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useBlink } from "../hooks/use-blink";
import { usePersonality } from "../hooks/use-personality";
import { personaFor } from "../lib/persona";
import { jitter } from "../lib/scenes";
import { Bot } from "./bot";

export type Arrival = {
  /** Unique per check-in so a fast second arrival gets its own card. */
  id: string;
  name: string;
  /** Seed for the guest's own bot; stable so returning guests keep it. */
  seed: string;
};

const EASE = [0.23, 1, 0.32, 1] as const;

function Card({ arrival, reduced }: { arrival: Arrival; reduced: boolean }) {
  const persona = personaFor(arrival.seed);
  const eyesOpen = useBlink(0.2, !reduced);
  const personality = usePersonality(jitter(arrival.seed), !reduced);
  const rise = reduced ? {} : { y: 16 };
  return (
    <m.div
      animate={{ opacity: 1, transition: { duration: 0.2, ease: EASE } }}
      className="welcome"
      exit={{
        opacity: 0,
        transition: { duration: 0.2, ease: EASE },
        y: reduced ? 0 : -12,
      }}
      initial={{ opacity: 0 }}
    >
      <m.div
        animate={{
          opacity: 1,
          scale: 1,
          transition: reduced
            ? { duration: 0.25, ease: EASE }
            : { bounce: 0.34, duration: 0.75, type: "spring" },
          y: 0,
        }}
        className="welcome-bot"
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.82, y: 24 }}
      >
        <Bot
          expression={personality.expression}
          eyesOpen={eyesOpen}
          fill={persona.hex}
          gaze={personality.gaze}
          shape={persona.shape}
        />
      </m.div>
      <m.p
        animate={{
          filter: "blur(0px)",
          opacity: 1,
          transition: { delay: 0.12, duration: 0.32, ease: EASE },
          y: 0,
        }}
        className="welcome-name"
        initial={{ filter: "blur(4px)", opacity: 0, ...rise }}
      >
        {arrival.name}
      </m.p>
      <m.p
        animate={{
          filter: "blur(0px)",
          opacity: 1,
          transition: { delay: 0.22, duration: 0.32, ease: EASE },
          y: 0,
        }}
        className="welcome-line"
        initial={{ filter: "blur(4px)", opacity: 0, ...rise }}
      >
        just checked in
      </m.p>
    </m.div>
  );
}

export function Welcome({ arrival }: { arrival: Arrival | null }) {
  const reduced = useReducedMotion() ?? false;
  return (
    <AnimatePresence initial={false} mode="wait">
      {arrival ? (
        <Card arrival={arrival} key={arrival.id} reduced={reduced} />
      ) : null}
    </AnimatePresence>
  );
}
