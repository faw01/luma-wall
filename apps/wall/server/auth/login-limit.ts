import "server-only";
import { blobStore } from "@repo/ledger/blob-store";
import { z } from "zod";

const schema = z.object({
  attempts: z.number().int().nonnegative(),
  start: z.number(),
});
export function permitLoginAttempt() {
  return blobStore().update("security/login-window.json", schema, (value) => {
    const now = Date.now();
    let attemptWindow = value;
    if (now - attemptWindow.start >= 60_000) {
      attemptWindow = { attempts: 0, start: now };
    }
    if (attemptWindow.attempts >= 30) {
      return { changed: false, result: false, value: attemptWindow };
    }
    attemptWindow.attempts += 1;
    return { changed: true, result: true, value: attemptWindow };
  });
}
