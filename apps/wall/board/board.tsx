"use client";
import { WAITING_PROMPT } from "@repo/checkin/board";
import { boardSnapshotSchema } from "@repo/checkin/snapshot";
import { Counter } from "@repo/design-system/components/counter";
import { Stage, type StagePoint } from "@repo/design-system/components/stage";
import { type Arrival, Welcome } from "@repo/design-system/components/welcome";
import { domAnimation, LazyMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { newArrivals } from "./arrivals";

const CARD_POINT: StagePoint = { x: 0.5, y: 0.5 };
export function Board() {
  const timer = useRef(0);
  const lastSeen = useRef<Set<string> | null>(null);
  const currentArrival = useRef<string | null>(null);
  const waiting = useRef<Arrival[]>([]);
  const showing = useRef(false);
  const [checkedIn, setCheckedIn] = useState(0);
  const [prompt, setPrompt] = useState(WAITING_PROMPT);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const [disconnected, setDisconnected] = useState(false);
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
    const source = new EventSource("/api/board/stream");
    const snapshot = (event: MessageEvent<string>) => {
      const parsed = boardSnapshotSchema.safeParse(JSON.parse(event.data));
      if (!parsed.success) {
        setDisconnected(true);
        return;
      }
      const { data } = parsed;
      setCheckedIn(data.checkedIn);
      setPrompt(data.lastPrompt);
      const active = new Set(data.recent.map((guest) => guest.seed));
      const fresh = newArrivals(lastSeen.current, data.recent);
      lastSeen.current = active;
      waiting.current = waiting.current.filter((guest) =>
        active.has(guest.seed)
      );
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
    };
    const heartbeat = (event: MessageEvent<string>) => {
      const parsed: unknown = JSON.parse(event.data);
      setDisconnected(
        typeof parsed !== "object" ||
          parsed === null ||
          !("at" in parsed) ||
          typeof parsed.at !== "number" ||
          Date.now() - parsed.at > 45_000
      );
    };
    const failed = () => setDisconnected(true);
    source.addEventListener("snapshot", snapshot);
    source.addEventListener("heartbeat", heartbeat);
    source.addEventListener("connection", failed);
    source.onerror = failed;
    return () => source.close();
  }, [showNext]);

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
        </header>
        <section aria-live="polite" className="hud-count">
          <p className="count-label">Checked in</p>
          <Counter value={checkedIn} />
          <p className="status" role="status">
            {prompt}
          </p>
        </section>
        <Welcome arrival={arrival} />
        {disconnected ? (
          <p className="connection-warning" role="status">
            Reconnecting to live arrivals…
          </p>
        ) : null}
      </main>
    </LazyMotion>
  );
}
