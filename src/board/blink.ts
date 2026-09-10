/** Blink targets and spring from the installed Grok Bot character renderer. */
export const BLINK_SPRING = { stiffness: 676, damping: 52, mass: 1, restDelta: 0.001, restSpeed: 0.001 };

export function startBlinking(onChange: (openness: number) => void, seed: number): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function later(delay: number, action: () => void) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      action();
    }, delay);
    timers.add(timer);
  }

  function blink() {
    onChange(0.05);
    later(150, () => onChange(1.08));
    later(300, () => onChange(1));
    if (Math.random() < 0.14) {
      later(370, () => onChange(0.05));
      later(480, () => onChange(1));
    }
    later(6_000 + Math.random() * 8_000, blink);
  }

  later(1_500 + seed * 5_500, blink);
  return () => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };
}
