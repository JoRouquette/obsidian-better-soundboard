import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingFade, type FadeTimers } from "../util/pendingFade";

const timers: FadeTimers = {
  set: (handler, ms) => setTimeout(handler, ms) as unknown as number,
  clear: (id) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>),
};

describe("PendingFade", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the end action once, then settles", async () => {
    const fade = new PendingFade(timers);
    const onEnd = vi.fn();
    const done = fade.begin();
    fade.after(400, onEnd);
    expect(fade.active).toBe(true);

    await vi.advanceTimersByTimeAsync(399);
    expect(onEnd).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(fade.active).toBe(false);
  });

  it("cancel settles the promise and the stale timer never acts", async () => {
    const fade = new PendingFade(timers);
    const onEnd = vi.fn();
    const done = fade.begin();
    fade.after(400, onEnd);

    fade.cancel();
    await done;
    await vi.advanceTimersByTimeAsync(1000);
    expect(onEnd).not.toHaveBeenCalled();
    expect(fade.active).toBe(false);
  });

  it("begin cancels the fade that was pending", async () => {
    const fade = new PendingFade(timers);
    const first = vi.fn();
    const second = vi.fn();
    const firstDone = fade.begin();
    fade.after(400, first);

    const secondDone = fade.begin();
    fade.after(100, second);
    await firstDone;

    await vi.advanceTimersByTimeAsync(500);
    await secondDone;
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("end settles a fade whose timer is run by someone else", async () => {
    const fade = new PendingFade(timers);
    const done = fade.begin();
    fade.end();
    await done;
    expect(fade.active).toBe(false);
  });

  it("settles even when the end action throws", async () => {
    const fade = new PendingFade(timers);
    const done = fade.begin();
    fade.after(10, () => {
      throw new Error("boom");
    });
    await expect(vi.advanceTimersByTimeAsync(10)).rejects.toThrow("boom");
    await done;
    expect(fade.active).toBe(false);
  });

  it("cancel without a pending fade does nothing", () => {
    const fade = new PendingFade(timers);
    expect(() => fade.cancel()).not.toThrow();
  });
});
