import type { BoardState, CreditResult } from "./types";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assignUnusedCode(
  state: BoardState,
  email: string,
): { state: BoardState; result: CreditResult } {
  const key = normalizeEmail(email);
  if (key in state.creditByEmail) {
    return { state, result: { kind: "alreadySent" } };
  }

  const [next, ...rest] = state.unusedCodes;
  if (next === undefined) {
    return { state, result: { kind: "noneAvailable" } };
  }

  return {
    state: {
      ...state,
      unusedCodes: rest,
      creditByEmail: { ...state.creditByEmail, [key]: next },
    },
    result: { kind: "code", code: next },
  };
}
