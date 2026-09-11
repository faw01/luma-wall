"use client";

import { useEffect, useState } from "react";
import { personalityAt } from "../lib/personality";

export function usePersonality(seed: number, active: boolean) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!active) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) {
        return;
      }
      timer = setTimeout(() => {
        count += 1;
        setStep(count);
        schedule();
      }, personalityAt(seed, count).hold);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [seed, active]);
  return personalityAt(seed, active ? step : 0);
}
