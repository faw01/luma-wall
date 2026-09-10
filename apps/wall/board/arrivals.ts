import type { BoardSnapshot } from "@repo/checkin/board-snapshot";
export function newArrivals(
  previous: Set<string> | null,
  recent: BoardSnapshot["recent"]
) {
  return previous === null
    ? []
    : recent.filter((guest) => !previous.has(guest.seed));
}
