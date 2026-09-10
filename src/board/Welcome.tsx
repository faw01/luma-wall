"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Bot } from "./Bot";
import { personaFor } from "./persona";
import { useBlink } from "./useBlink";
import { usePersonality } from "./usePersonality";
import { jitter } from "./scenes";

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
      className="welcome"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.2, ease: EASE } }}
      exit={{ opacity: 0, y: reduced ? 0 : -12, transition: { duration: 0.2, ease: EASE } }}
    >
      <m.div
        className="welcome-bot"
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.82, y: 24 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: reduced
            ? { duration: 0.25, ease: EASE }
            : { type: "spring", duration: 0.75, bounce: 0.34 },
        }}
      >
        <Bot shape={persona.shape} fill={persona.hex} eyesOpen={eyesOpen} gaze={personality.gaze} expression={personality.expression} />
      </m.div>
      <m.p
        className="welcome-name"
        initial={{ opacity: 0, filter: "blur(4px)", ...rise }}
        animate={{ opacity: 1, filter: "blur(0px)", y: 0, transition: { duration: 0.32, ease: EASE, delay: 0.12 } }}
      >
        {arrival.name}
      </m.p>
      <m.p
        className="welcome-line"
        initial={{ opacity: 0, filter: "blur(4px)", ...rise }}
        animate={{ opacity: 1, filter: "blur(0px)", y: 0, transition: { duration: 0.32, ease: EASE, delay: 0.22 } }}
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
      {arrival ? <Card key={arrival.id} arrival={arrival} reduced={reduced} /> : null}
    </AnimatePresence>
  );
}
