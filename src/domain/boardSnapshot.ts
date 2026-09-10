import { z } from "zod";
export const boardSnapshotSchema = z.object({
  checkedIn: z.number().int().nonnegative(), capacity: z.number().int().positive(),
  lastPrompt: z.string(), lastGuest: z.string().nullable(),
  recent: z.array(z.object({ name: z.string(), seed: z.string() })),
  lastSyncAt: z.number().nullable(),
});
export type BoardSnapshot = z.infer<typeof boardSnapshotSchema>;
