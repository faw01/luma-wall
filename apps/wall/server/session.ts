import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
export const SESSION_COOKIE = "grokbot-session";
const DIGITS_ONLY = /^\d+$/;
const LIFETIME = 7 * 24 * 60 * 60;
function secret() {
  const value = process.env.WALL_SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("Wall access is not configured.");
  }
  return value;
}
function equal(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest()
  );
}
function signature(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function verifyPassword(password: string) {
  const expected = process.env.WALL_PASSWORD_HASH;
  return (
    !!expected &&
    password.length >= 20 &&
    password.length <= 200 &&
    equal(createHash("sha256").update(password).digest("hex"), expected)
  );
}
export async function hasSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(token && process.env.WALL_SESSION_SECRET)) {
    return false;
  }
  const [expires, signed, extra] = token.split(".");
  return (
    !extra &&
    !!expires &&
    !!signed &&
    DIGITS_ONLY.test(expires) &&
    Number(expires) > Date.now() &&
    equal(signature(expires), signed)
  );
}
export async function createSession() {
  const expires = String(Date.now() + LIFETIME * 1000);
  (await cookies()).set(SESSION_COOKIE, `${expires}.${signature(expires)}`, {
    httpOnly: true,
    maxAge: LIFETIME,
    path: "/",
    sameSite: "strict",
    secure: !!process.env.VERCEL,
  });
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }
  try {
    const url = new URL(origin);
    return (
      url.host === request.headers.get("host") &&
      (url.protocol === "https:" ||
        (!process.env.VERCEL && url.protocol === "http:"))
    );
  } catch {
    return false;
  }
}
