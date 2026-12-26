import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeferredWriter } from '../util/deferredWriter';
import type { TimerApi } from '../util/rescanScheduler';

const timers: TimerApi = {
  setTimeout: (cb, ms) => setTimeout(cb, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
};

describe('DeferredWriter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces a burst of schedule() calls into one write after the delay', async () => {
    const write = vi.fn(async () => undefined);
    const w = new DeferredWriter(write, timers, { delayMs: 2000 });
    for (let i = 0; i < 50; i++) {
      w.schedule();
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1100);
    expect(write).toHaveBeenCalledTimes(1);
    expect(w.hasPending).toBe(false);
  });

  it('flush writes immediately and cancels the pending timer', async () => {
    const write = vi.fn(async () => undefined);
    const w = new DeferredWriter(write, timers, { delayMs: 2000 });
    w.schedule();
    await w.flush();
    expect(write).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('never runs two writes in parallel and coalesces queued flushes', async () => {
    let active = 0;
    let maxActive = 0;
    const releases: Array<() => void> = [];
    const write = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          active++;
          maxActive = Math.max(maxActive, active);
          releases.push(() => {
            active--;
            resolve();
          });
        }),
    );
    const w = new DeferredWriter(write, timers);

    const first = w.flush();
    await vi.advanceTimersByTimeAsync(0);
    const second = w.flush();
    const third = w.flush();
    expect(second).toBe(third);
    expect(write).toHaveBeenCalledTimes(1);

    releases[0]();
    await first;
    await vi.advanceTimersByTimeAsync(0);
    expect(write).toHaveBeenCalledTimes(2);
    releases[1]();
    await Promise.all([second, third]);

    expect(maxActive).toBe(1);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('writes the state as it is when the write starts', async () => {
    const state = { v: 1 };
    const written: number[] = [];
    const w = new DeferredWriter(
      async () => {
        written.push(state.v);
      },
      timers,
      { delayMs: 2000 },
    );
    state.v = 1;
    w.schedule();
    state.v = 2;
    state.v = 3;
    await vi.advanceTimersByTimeAsync(2000);
    expect(written).toEqual([3]);
  });

  it('reports errors, resolves, and keeps working', async () => {
    const onError = vi.fn();
    const write = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(undefined);
    const w = new DeferredWriter(write, timers, { onError });
    await expect(w.flush()).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(1);
    await w.flush();
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('flushIfPending writes only when a deferred change is waiting', async () => {
    const write = vi.fn(async () => undefined);
    const w = new DeferredWriter(write, timers, { delayMs: 2000 });

    await w.flushIfPending();
    expect(write).not.toHaveBeenCalled();

    w.schedule();
    expect(w.hasPending).toBe(true);
    await w.flushIfPending();
    expect(write).toHaveBeenCalledTimes(1);
    expect(w.hasPending).toBe(false);

    await w.flushIfPending();
    await vi.advanceTimersByTimeAsync(5000);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps changes requested while a write is in flight', async () => {
    const seen: number[] = [];
    const state = { v: 1 };
    let release: () => void = () => undefined;
    let first = true;
    const w = new DeferredWriter(
      () => {
        seen.push(state.v);
        if (!first) return Promise.resolve();
        first = false;
        return new Promise<void>((r) => (release = r));
      },
      timers,
      { delayMs: 100 },
    );

    w.schedule();
    await vi.advanceTimersByTimeAsync(100);
    expect(seen).toEqual([1]);

    state.v = 2;
    w.schedule();
    expect(w.hasPending).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(200);
    expect(seen).toEqual([1, 2]);
  });

  it('dispose drops deferred writes but flush still works for the final save', async () => {
    const write = vi.fn(async () => undefined);
    const w = new DeferredWriter(write, timers, { delayMs: 100 });
    w.schedule();
    w.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(write).not.toHaveBeenCalled();
    w.schedule();
    await vi.advanceTimersByTimeAsync(1000);
    expect(write).not.toHaveBeenCalled();
    await w.flush();
    expect(write).toHaveBeenCalledTimes(1);
  });
});
