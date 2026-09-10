import type { BoardState, CreditResult } from "./types";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assignUnusedCode(
  state: BoardState,
  email: string
): { state: BoardState; result: CreditResult } {
  const key = normalizeEmail(email);
  if (key in state.creditByEmail) {
    return { result: { kind: "alreadySent" }, state };
  }

  const [next, ...rest] = state.unusedCodes;
  if (next === undefined) {
    return { result: { kind: "noneAvailable" }, state };
  }

  return {
    result: { code: next, kind: "code" },
    state: {
      ...state,
      creditByEmail: { ...state.creditByEmail, [key]: next },
      unusedCodes: rest,
    },
  };
}
