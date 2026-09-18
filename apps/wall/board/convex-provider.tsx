"use client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";

// The deployment URL is not a secret — it is the websocket endpoint the wall
// connects to, and every Convex function behind it validates its own access.
// The wall view token is the secret, and it arrives as a prop from the
// password-gated server component, never from a NEXT_PUBLIC_* variable.
const url = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!url) {
  throw new Error(
    "NEXT_PUBLIC_CONVEX_URL is not set. Run `npx convex dev` to write it into .env.local."
  );
}
const convex = new ConvexReactClient(url);

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
