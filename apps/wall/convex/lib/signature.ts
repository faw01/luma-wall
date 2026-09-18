// packages/checkin/signature.ts rewritten against Web Crypto.
//
// The original uses node:crypto (createHmac + timingSafeEqual). A Convex http
// action runs in the V8 isolate, which has no Node builtins — importing
// node:crypto there fails to bundle, and marking http.ts "use node" is not an
// option because httpAction is not a Node-runtime function. crypto.subtle is
// ambient in the default runtime and needs no import.
//
// Same wire contract as the Next.js route it replaces:
//   header:  webhook-signature: t=<unix seconds>,v1=<lowercase hex>
//   message: `${timestamp}.${rawBody}`
//   mac:     HMAC-SHA256, hex
//   skew:    +/- 5 minutes

const MAX_SKEW_MS = 5 * 60 * 1000;

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * Constant-time string comparison. Stands in for node's timingSafeEqual over
 * two hex buffers, including its "different lengths is an immediate false"
 * behaviour — the original bailed on a length mismatch before comparing.
 */
export function secretsMatch(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    // biome-ignore lint/suspicious/noBitwiseOperators: constant-time compare. Accumulating every character's difference without short-circuiting is the entire point; rewriting this as === with an early return reintroduces the timing leak this function exists to remove.
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyLumaSignature(args: {
  secret: string;
  header: string | null;
  body: string;
  nowMs: number;
}): Promise<boolean> {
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

  const timestamp = parts.t;
  const actual = parts.v1;
  if (!(timestamp && actual)) {
    return false;
  }

  const sentMs = Number(timestamp) * 1000;
  if (!Number.isFinite(sentMs) || Math.abs(args.nowMs - sentMs) > MAX_SKEW_MS) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(args.secret),
    { hash: "SHA-256", name: "HMAC" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${args.body}`)
  );

  // Lowercase hex, compared verbatim — node's digest("hex") is lowercase and
  // the original compared the hex bytes, so an uppercase v1 failed there too.
  return secretsMatch(toHex(new Uint8Array(mac)), actual);
}
