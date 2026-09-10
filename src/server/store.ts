import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { emptyBoard } from "@/domain/checkin";
import { ingestWebhook } from "@/domain/ingest";
import type { BoardState, CheckInEffect, CreditResult } from "@/domain/types";
import {
  boardDataFile,
  creditCodesFromEnv,
  eventCapacity,
} from "./config";

function seedBoard(): BoardState {
  return emptyBoard({
    capacity: eventCapacity(),
    unusedCodes: creditCodesFromEnv(),
  });
}

function isBoardState(value: unknown): value is BoardState {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record["capacity"] === "number" &&
    Array.isArray(record["checkIns"]) &&
    typeof record["lastPrompt"] === "string" &&
    typeof record["creditByEmail"] === "object" &&
    record["creditByEmail"] !== null &&
    Array.isArray(record["unusedCodes"])
  );
}

function loadFromDisk(file: string): BoardState {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (isBoardState(parsed)) {
      const seeded = creditCodesFromEnv();
      const known = new Set(Object.values(parsed.creditByEmail));
      const extras = seeded.filter(
        (code) => !known.has(code) && !parsed.unusedCodes.includes(code),
      );
      return {
        ...parsed,
        capacity: eventCapacity(),
        unusedCodes: [...parsed.unusedCodes, ...extras],
      };
    }
  } catch {
    // missing or unreadable file starts empty
  }
  return seedBoard();
}

function persist(file: string, state: BoardState): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

let memory: BoardState | null = null;

export function getBoard(): BoardState {
  if (!memory) {
    memory = loadFromDisk(boardDataFile());
  }
  return memory;
}

export function resetStore(state: BoardState = seedBoard()): BoardState {
  memory = state;
  return memory;
}

export function ingestPayload(payload: unknown): {
  state: BoardState;
  effect: CheckInEffect;
  credit: CreditResult | null;
} {
  const current = getBoard();
  const next = ingestWebhook(current, payload);
  memory = next.state;
  persist(boardDataFile(), memory);
  return next;
}

export type BoardSnapshot = {
  checkedIn: number;
  capacity: number;
  lastPrompt: string;
  lastGuest: string | null;
};

export function snapshot(): BoardSnapshot {
  const state = getBoard();
  const last = state.checkIns[state.checkIns.length - 1];
  return {
    checkedIn: state.checkIns.length,
    capacity: state.capacity,
    lastPrompt: state.lastPrompt,
    lastGuest: last ? last.firstName : null,
  };
}
