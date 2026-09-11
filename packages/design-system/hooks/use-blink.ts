"use client";

import { useSpring } from "motion/react";
import { useEffect } from "react";
import { BLINK_SPRING, startBlinking } from "../lib/blink";

export function useBlink(seed: number, enabled = true) {
  const openness = useSpring(1, BLINK_SPRING);

  useEffect(() => {
    let stop: (() => void) | undefined;
    function resume() {
      stop?.();
      openness.jump(1);
      stop =
        enabled && !document.hidden
          ? startBlinking((value) => openness.set(value), seed)
          : undefined;
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      stop?.();
      document.removeEventListener("visibilitychange", resume);
      openness.stop();
    };
  }, [enabled, seed, openness]);

  return openness;
}
