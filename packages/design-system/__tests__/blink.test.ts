import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBlinking } from "../lib/blink";

describe("Grok Bot blinking", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("closes, opens slightly wide, and settles on the app's timing", () => {
    const changed = vi.fn();
    const stop = startBlinking(changed, 0);
    vi.advanceTimersByTime(1499);
    expect(changed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(changed).toHaveBeenLastCalledWith(0.05);
    vi.advanceTimersByTime(150);
    expect(changed).toHaveBeenLastCalledWith(1.08);
    vi.advanceTimersByTime(150);
    expect(changed).toHaveBeenLastCalledWith(1);
    vi.advanceTimersByTime(9699);
    expect(changed).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1);
    expect(changed).toHaveBeenLastCalledWith(0.05);
    stop();
  });

  it("occasionally adds the app's second blink", () => {
    vi.mocked(Math.random).mockReturnValue(0.1);
    const changed = vi.fn();
    const stop = startBlinking(changed, 0);
    vi.advanceTimersByTime(1980);
    expect(changed.mock.calls.map(([value]) => value)).toEqual([
      0.05, 1.08, 1, 0.05, 1,
    ]);
    stop();
  });

  it("stops pending eyelid changes and the next blink when removed", () => {
    const changed = vi.fn();
    const stop = startBlinking(changed, 0);
    vi.advanceTimersByTime(1500);
    stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("gives different bots independent first blinks", () => {
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = startBlinking(first, 0);
    const stopSecond = startBlinking(second, 1);
    vi.advanceTimersByTime(1500);
    expect(first).toHaveBeenCalledWith(0.05);
    expect(second).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5500);
    expect(second).toHaveBeenCalledWith(0.05);
    stopFirst();
    stopSecond();
  });
});
