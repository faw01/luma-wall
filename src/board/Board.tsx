"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatCount } from "@/domain/checkin";
import { WAITING_PROMPT } from "@/domain/types";
import { CharacterField } from "./CharacterField";
import { DEMO_GUESTS } from "./demoGuests";

type Snapshot = {
  checkedIn: number;
  capacity: number;
  lastPrompt: string;
  lastGuest: string | null;
};

const DEFAULT_CAPACITY = 100;

function klClock(now: Date): string {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(now);
}

export function Board() {
  const demoIndex = useRef(0);
  const [mode, setMode] = useState<"demo" | "live">("live");
  const [demoRunning, setDemoRunning] = useState(false);
  const [checkedIn, setCheckedIn] = useState(0);
  const [capacity, setCapacity] = useState(DEFAULT_CAPACITY);
  const [prompt, setPrompt] = useState(WAITING_PROMPT);
  const [help, setHelp] = useState(false);
  const [clock, setClock] = useState("");
  const [flash, setFlash] = useState(false);

  const announce = useCallback((name: string, count: number) => {
    setCheckedIn(count);
    setPrompt(`${name} just checked in`);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 700);
  }, []);

  const resetDemo = useCallback(() => {
    demoIndex.current = 0;
    setCheckedIn(0);
    setPrompt(WAITING_PROMPT);
    setFlash(false);
  }, []);

  const nextDemoGuest = useCallback(() => {
    if (demoIndex.current >= DEMO_GUESTS.length) {
      setDemoRunning(false);
      return;
    }
    const name = DEMO_GUESTS[demoIndex.current];
    if (!name) {
      return;
    }
    demoIndex.current += 1;
    announce(name, demoIndex.current);
  }, [announce]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      setMode("demo");
      setDemoRunning(true);
    }
  }, []);

  useEffect(() => {
    const tick = () => setClock(klClock(new Date()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (mode !== "demo" || !demoRunning) {
      return;
    }
    const first = window.setTimeout(nextDemoGuest, 400);
    const id = window.setInterval(nextDemoGuest, 2800);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [demoRunning, mode, nextDemoGuest]);

  useEffect(() => {
    if (mode !== "live") {
      return;
    }
    let cancelled = false;
    const pull = async () => {
      try {
        const response = await fetch("/api/board", { cache: "no-store" });
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as Snapshot;
        if (cancelled) {
          return;
        }
        setCapacity(data.capacity);
        setCheckedIn(data.checkedIn);
        setPrompt(data.lastPrompt);
      } catch {
        // keep last frame if the laptop drops the poll
      }
    };
    void pull();
    const id = window.setInterval(() => {
      void pull();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [mode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        setHelp((open) => !open);
        return;
      }
      if (event.key === "Escape") {
        if (help) {
          setHelp(false);
          return;
        }
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        }
        return;
      }
      if (event.key === "d" || event.key === "D") {
        setMode((current) => {
          const next = current === "demo" ? "live" : "demo";
          if (next === "demo") {
            setDemoRunning(true);
          } else {
            setDemoRunning(false);
          }
          return next;
        });
        return;
      }
      if (event.key === "r" || event.key === "R") {
        if (mode === "demo") {
          resetDemo();
        }
        return;
      }
      if (event.key === " " && mode === "demo") {
        event.preventDefault();
        nextDemoGuest();
        return;
      }
      if (event.key === "f" || event.key === "F") {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void document.documentElement.requestFullscreen();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, mode, nextDemoGuest, resetDemo]);

  const countLabel = `${formatCount(checkedIn)}/${capacity}`;

  return (
    <main
      className="board"
      data-mode={mode}
      data-flash={flash ? "true" : "false"}
    >
      <CharacterField flash={flash} />
      <div className="scanlines" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />

      <header className="hud-tr">
        <p className="label">CHECK-INS</p>
        <p className="count" aria-label="Check-in count">
          {countLabel}
        </p>
        <p className="prompt" role="status" aria-live="polite">
          <span className="caret">&gt;</span> {prompt}
          <span className="blink">_</span>
        </p>
      </header>

      <footer className="hud-bl">
        <p className="prompt">
          <span className="caret">&gt;</span> grok bot · kuala lumpur
        </p>
      </footer>

      <p className="hud-br">
        {clock}
        {clock ? " · KL" : ""}
        {mode === "demo" ? " · DEMO" : ""}
      </p>

      {help ? (
        <aside className="help" aria-label="Keyboard shortcuts">
          <p>GROK BOT · KUALA LUMPUR</p>
          <ul>
            <li>
              <kbd>D</kbd> demo / live
            </li>
            <li>
              <kbd>Space</kbd> next demo guest
            </li>
            <li>
              <kbd>R</kbd> reset demo
            </li>
            <li>
              <kbd>F</kbd> fullscreen
            </li>
            <li>
              <kbd>?</kbd> this help
            </li>
          </ul>
        </aside>
      ) : null}
    </main>
  );
}
