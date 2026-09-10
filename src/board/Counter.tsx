"use client";

import { AnimatePresence, m } from "motion/react";

const EASE = [0.23, 1, 0.32, 1] as const;

type CounterProps = {
  value: number;
};

export function Counter({ value }: CounterProps) {
  const digits = String(value);
  return (
    <p className="count" aria-label="Check-in count">
      <span className="count-digits" style={{ inlineSize: `${digits.length}ch` }}>
        <AnimatePresence initial={false} mode="wait">
          <m.span
            key={digits}
            className="count-roll"
            initial={{ y: "0.6em", opacity: 0 }}
            animate={{ y: 0, opacity: 1, transition: { duration: 0.22, ease: EASE } }}
            exit={{ y: "-0.6em", opacity: 0, transition: { duration: 0.12, ease: EASE } }}
          >
            {digits.split("").map((digit, place) => (
              <span key={place} className="count-digit">
                {digit}
              </span>
            ))}
          </m.span>
        </AnimatePresence>
      </span>
    </p>
  );
}
