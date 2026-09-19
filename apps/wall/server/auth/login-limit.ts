import "server-only";

/**
 * Login throttling, per server instance.
 *
 * This used to persist the window to Vercel Blob, which made a storage outage
 * fatal: when the Blob store was suspended, `update` threw 403 and every
 * POST /login returned a 500 with no way in. A rate limiter must never be able
 * to lock out the thing it protects.
 *
 * The window now lives in memory. On serverless that means the limit is per
 * instance rather than global, so a burst spread across instances gets more
 * than 30 tries a minute. That is a deliberate trade: the wall password is a
 * 20+ character random string checked against a SHA-256 hash, so this exists
 * to blunt a hammering client, not to be the security boundary. It costs one
 * fewer external dependency on the only path into the wall.
 */
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 30;

let attempts = 0;
let start = 0;

export function permitLoginAttempt(): Promise<boolean> {
  const now = Date.now();
  if (now - start >= WINDOW_MS) {
    attempts = 0;
    start = now;
  }
  if (attempts >= MAX_ATTEMPTS) {
    return Promise.resolve(false);
  }
  attempts += 1;
  return Promise.resolve(true);
}
