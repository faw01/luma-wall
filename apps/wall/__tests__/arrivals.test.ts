import { describe, expect, it } from "vitest";
import { newArrivals } from "../board/arrivals";

const a = { name: "A", seed: "a" };
const b = { name: "B", seed: "b" };
describe("welcome transitions", () => {
  it("announces a replacement even when the total stays unchanged", () => {
    expect(newArrivals(new Set(["a"]), [b])).toEqual([b]);
  });
  it("announces a re-check-in after an observed undo", () => {
    expect(newArrivals(new Set(["a"]), [])).toEqual([]);
    expect(newArrivals(new Set(), [a])).toEqual([a]);
  });
  it("does not replay existing arrivals on first load or a stream reconnect", () => {
    expect(newArrivals(null, [a])).toEqual([]);
    expect(newArrivals(new Set(["a"]), [a])).toEqual([]);
  });
});
