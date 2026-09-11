import type { BoardSnapshot } from "@repo/checkin/snapshot";
export function newArrivals(
  previous: Set<string> | null,
  recent: BoardSnapshot["recent"]
) {
  return previous === null
    ? []
    : recent.filter((guest) => !previous.has(guest.seed));
}
