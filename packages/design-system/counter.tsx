"use client";

import { AnimatePresence, m } from "motion/react";

const EASE = [0.23, 1, 0.32, 1] as const;

type CounterProps = {
  value: number;
};

export function Counter({ value }: CounterProps) {
  const digits = String(value);
  return (
    <p className="count">
      <span
        className="count-digits"
        style={{ inlineSize: `${digits.length}ch` }}
      >
        <AnimatePresence initial={false} mode="wait">
          <m.span
            animate={{
              opacity: 1,
              transition: { duration: 0.22, ease: EASE },
              y: 0,
            }}
            className="count-roll"
            exit={{
              opacity: 0,
              transition: { duration: 0.12, ease: EASE },
              y: "-0.6em",
            }}
            initial={{ opacity: 0, y: "0.6em" }}
            key={digits}
          >
            {digits.split("").map((digit, place) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed-position items never reorder
              <span className="count-digit" key={place}>
                {digit}
              </span>
            ))}
          </m.span>
        </AnimatePresence>
      </span>
    </p>
  );
}
