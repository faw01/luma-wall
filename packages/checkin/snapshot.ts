import { z } from "zod";
import type { Board } from "./board";

/** What the wall is allowed to see: counts, names and seeds, never emails or codes. */
export const boardSnapshotSchema = z.object({
  capacity: z.number().int().positive(),
  checkedIn: z.number().int().nonnegative(),
  lastGuest: z.string().nullable(),
  lastPrompt: z.string(),
  lastSyncAt: z.number().nullable(),
  recent: z.array(z.object({ name: z.string(), seed: z.string() })),
});
export type BoardSnapshot = z.infer<typeof boardSnapshotSchema>;

export function boardSnapshot(
  board: Board,
  lastSyncAt: number | null
): BoardSnapshot {
  return {
    capacity: board.capacity,
    checkedIn: board.checkIns.length,
    lastGuest: board.checkIns.at(-1)?.firstName ?? null,
    lastPrompt: board.lastPrompt,
    lastSyncAt,
    recent: board.checkIns.map(({ firstName, guestId }) => ({
      name: firstName,
      seed: guestId,
    })),
  };
}
