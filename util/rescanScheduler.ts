/**
 * Coalescing scheduler for library rescans.
 * - debounce, capped so a continuous burst cannot postpone the rescan forever;
 * - at most one run in flight; requests made meanwhile set a dirty flag and
 *   trigger a single follow-up run;
 * - timers are injected (no `window` in unit tests).
 */

export interface TimerApi {
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
}

export interface RescanSchedulerOptions {
  delayMs?: number;
  maxWaitMs?: number;
  onError?: (error: unknown) => void;
}

export class RescanScheduler {
  private readonly delayMs: number;
  private readonly maxWaitMs: number;
  private timer: unknown = null;
  private firstRequestAt: number | null = null;
  private running = false;
  private dirty = false;
  private disposed = false;

  constructor(
    private readonly run: () => Promise<void>,
    private readonly timers: TimerApi,
    private readonly options: RescanSchedulerOptions = {},
  ) {
    this.delayMs = options.delayMs ?? 300;
    this.maxWaitMs = options.maxWaitMs ?? 1500;
  }

  request(): void {
    if (this.disposed) return;
    if (this.running) {
      this.dirty = true;
      return;
    }

    const now = this.timers.now();
    if (this.firstRequestAt === null) this.firstRequestAt = now;
    if (this.timer !== null) this.timers.clearTimeout(this.timer);

    const remainingCap = Math.max(0, this.firstRequestAt + this.maxWaitMs - now);
    const wait = Math.min(this.delayMs, remainingCap);
    this.timer = this.timers.setTimeout(() => {
      void this.fire();
    }, wait);
  }

  /** Cancels any pending run; an in-flight run is left to finish but never restarts. */
  dispose(): void {
    this.disposed = true;
    this.dirty = false;
    this.firstRequestAt = null;
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async fire(): Promise<void> {
    this.timer = null;
    this.firstRequestAt = null;
    if (this.disposed) return;

    this.running = true;
    try {
      await this.run();
    } catch (err) {
      this.options.onError?.(err);
    } finally {
      this.running = false;
    }

    if (this.dirty && !this.disposed) {
      this.dirty = false;
      this.request();
    }
  }
}
