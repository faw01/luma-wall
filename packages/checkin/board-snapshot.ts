import { z } from "zod";
export const boardSnapshotSchema = z.object({
  capacity: z.number().int().positive(),
  checkedIn: z.number().int().nonnegative(),
  lastGuest: z.string().nullable(),
  lastPrompt: z.string(),
  lastSyncAt: z.number().nullable(),
  recent: z.array(z.object({ name: z.string(), seed: z.string() })),
});
export type BoardSnapshot = z.infer<typeof boardSnapshotSchema>;
