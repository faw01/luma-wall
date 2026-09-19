"use client";
import { WAITING_PROMPT } from "@repo/checkin/board";
import { Counter } from "@repo/design-system/components/counter";
import { Stage, type StagePoint } from "@repo/design-system/components/stage";
import { type Arrival, Welcome } from "@repo/design-system/components/welcome";
import { useQuery } from "convex/react";
import { domAnimation, LazyMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/convex/_generated/api";
import { newArrivals } from "./arrivals";

const CARD_POINT: StagePoint = { x: 0.5, y: 0.5 };
export function Board({ token }: { token: string }) {
  const timer = useRef(0);
  const lastSeen = useRef<Set<string> | null>(null);
  const currentArrival = useRef<string | null>(null);
  const waiting = useRef<Arrival[]>([]);
  const showing = useRef(false);
  const [arrival, setArrival] = useState<Arrival | null>(null);

  // One websocket subscription. Convex re-runs this query and pushes a new
  // snapshot whenever the board actually changes, and it owns its own
  // reconnection. That replaces the EventSource lifecycle, the 110s stream
  // rollover, the heartbeat-staleness check and the "Reconnecting to live
  // arrivals…" banner that could latch on forever — there is nothing left to
  // poll, so an idle wall costs nothing.
  const snapshot = useQuery(api.board.snapshot, { token });
  const checkedIn = snapshot?.checkedIn ?? 0;
  const prompt = snapshot?.lastPrompt ?? WAITING_PROMPT;

  const showNext = useCallback(() => {
    const next = waiting.current.shift();
    showing.current = !!next;
    setArrival(next ?? null);
    currentArrival.current = next?.seed ?? null;
    if (next) {
      timer.current = window.setTimeout(
        showNext,
        waiting.current.length ? 2600 : 4200
      );
    }
  }, []);

  useEffect(() => {
    if (!snapshot) {
      return;
    }
    const active = new Set(snapshot.recent.map((guest) => guest.seed));
    const fresh = newArrivals(lastSeen.current, snapshot.recent);
    lastSeen.current = active;
    waiting.current = waiting.current.filter((guest) => active.has(guest.seed));
    for (const guest of fresh) {
      waiting.current.push({ id: `${guest.seed}-${Date.now()}`, ...guest });
    }
    // biome-ignore lint/suspicious/noUnnecessaryConditions: currentArrival.current is mutated by showNext, a sibling closure Biome's type inference can't see
    if (currentArrival.current && !active.has(currentArrival.current)) {
      window.clearTimeout(timer.current);
      showing.current = false;
      showNext();
      // biome-ignore lint/suspicious/noUnnecessaryConditions: showing.current is mutated by showNext, a sibling closure Biome's type inference can't see
    } else if (!showing.current) {
      showNext();
    }
  }, [snapshot, showNext]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "f" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      } else {
        document.documentElement.requestFullscreen().catch(() => undefined);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.clearTimeout(timer.current);
    };
  }, []);
  return (
    <LazyMotion features={domAnimation} strict>
      <main className="board">
        <Stage
          attention={arrival ? CARD_POINT : null}
          dimmed={arrival !== null}
        />
        <header className="hud-title">
          <p className="title-line">Grok Bot</p>
          <p className="title-line">Kuala Lumpur Meetup</p>
          <p className="title-line muted">
            Check in to claim your Grok Bot credits
          </p>
          <p className="title-line muted">Credits are sent to your email</p>
        </header>
        <section aria-live="polite" className="hud-count">
          <p className="count-label">Checked in</p>
          <Counter value={checkedIn} />
          <p className="status" role="status">
            {prompt}
          </p>
        </section>
        <Welcome arrival={arrival} />
        {snapshot === undefined ? (
          <p className="connection-warning" role="status">
            Connecting to live arrivals…
          </p>
        ) : null}
      </main>
    </LazyMotion>
  );
}
