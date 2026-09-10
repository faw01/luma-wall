import type { BoardSnapshot } from "@/domain/boardSnapshot";
export function newArrivals(previous: Set<string> | null, recent: BoardSnapshot["recent"]) {
  return previous === null ? [] : recent.filter((guest) => !previous.has(guest.seed));
}
