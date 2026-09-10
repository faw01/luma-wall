import "server-only";
import { z } from "zod";
import { updateJson } from "./blobJson";
const schema = z.object({ start: z.number(), attempts: z.number().int().nonnegative() });
export async function permitLoginAttempt() {
  return updateJson("security/login-window.json", schema, (value) => {
    const now = Date.now();
    if (now - value.start >= 60_000) value = { start: now, attempts: 0 };
    if (value.attempts >= 30) return { value, result: false, changed: false };
    value.attempts++;
    return { value, result: true, changed: true };
  });
}
