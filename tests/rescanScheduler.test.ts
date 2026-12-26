import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RescanScheduler, TimerApi } from '../util/rescanScheduler';

function makeTimers(): TimerApi {
  return {
    setTimeout: (cb, ms) => setTimeout(cb, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
  };
}

describe('RescanScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces a burst into a single run', async () => {
    const run = vi.fn(async () => undefined);
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 300, maxWaitMs: 1500 });
    s.request();
    await vi.advanceTimersByTimeAsync(200);
    s.request();
    await vi.advanceTimersByTimeAsync(200);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(150);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('caps the wait during a continuous burst', async () => {
    const run = vi.fn(async () => undefined);
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 300, maxWaitMs: 1000 });
    for (let i = 0; i < 20; i++) {
      s.request();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(run).toHaveBeenCalled();
    expect(run.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('runs once more after a request made while a run is in flight', async () => {
    let release: () => void = () => undefined;
    const run = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((r) => (release = r)))
      .mockResolvedValue(undefined);
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 100 });

    s.request();
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(1);

    s.request();
    s.request();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(1);

    release();
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('dispose cancels the pending run and prevents restarts', async () => {
    const run = vi.fn(async () => undefined);
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 100 });
    s.request();
    s.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).not.toHaveBeenCalled();
    s.request();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).not.toHaveBeenCalled();
  });

  it('dispose during a run drops the dirty follow-up', async () => {
    let release: () => void = () => undefined;
    const run = vi.fn(() => new Promise<void>((r) => (release = r)));
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 50 });
    s.request();
    await vi.advanceTimersByTimeAsync(50);
    s.request();
    s.dispose();
    release();
    await vi.advanceTimersByTimeAsync(500);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('reports errors and keeps working', async () => {
    const onError = vi.fn();
    const run = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(undefined);
    const s = new RescanScheduler(run, makeTimers(), { delayMs: 10, onError });
    s.request();
    await vi.advanceTimersByTimeAsync(10);
    expect(onError).toHaveBeenCalledTimes(1);
    s.request();
    await vi.advanceTimersByTimeAsync(10);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
