import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_SKEW_MS = 5 * 60 * 1000;

export function verifyLumaSignature(args: {
  secret: string;
  header: string | null;
  body: string;
  nowMs: number;
}): boolean {
  if (!args.header || args.secret.length === 0) {
    return false;
  }

  const parts: Record<string, string> = {};
  for (const part of args.header.split(",")) {
    const idx = part.indexOf("=");
    if (idx === -1) {
      continue;
    }
    parts[part.slice(0, idx)] = part.slice(idx + 1);
  }

  const timestamp = parts["t"];
  const actual = parts["v1"];
  if (!timestamp || !actual) {
    return false;
  }

  const sentMs = Number(timestamp) * 1000;
  if (!Number.isFinite(sentMs) || Math.abs(args.nowMs - sentMs) > MAX_SKEW_MS) {
    return false;
  }

  const expected = createHmac("sha256", args.secret)
    .update(`${timestamp}.${args.body}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(actual);
  return (
    expectedBuf.length === actualBuf.length &&
    timingSafeEqual(expectedBuf, actualBuf)
  );
}
