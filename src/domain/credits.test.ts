import { describe, expect, it } from "vitest";
import { emptyBoard } from "./checkin";
import { assignUnusedCode } from "./credits";

describe("assignUnusedCode", () => {
  it("hands the next unused code to a new email", () => {
    const board = emptyBoard({ unusedCodes: ["GB-001", "GB-002"] });
    const { state, result } = assignUnusedCode(board, "faw@example.com");
    expect(result).toEqual({ kind: "code", code: "GB-001" });
    expect(state.creditByEmail["faw@example.com"]).toBe("GB-001");
    expect(state.unusedCodes).toEqual(["GB-002"]);
  });

  it("returns alreadySent for the same email", () => {
    const seeded = assignUnusedCode(
      emptyBoard({ unusedCodes: ["GB-001", "GB-002"] }),
      "faw@example.com",
    );
    const again = assignUnusedCode(seeded.state, "FAW@example.com");
    expect(again.result).toEqual({ kind: "alreadySent" });
    expect(again.state.unusedCodes).toEqual(["GB-002"]);
    expect(again.state.creditByEmail["faw@example.com"]).toBe("GB-001");
  });

  it("returns noneAvailable when the pool is empty", () => {
    const { result, state } = assignUnusedCode(emptyBoard(), "faw@example.com");
    expect(result).toEqual({ kind: "noneAvailable" });
    expect(state.creditByEmail).toEqual({});
  });
});
