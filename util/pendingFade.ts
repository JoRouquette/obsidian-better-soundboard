export interface FadeTimers {
  set(handler: () => void, ms: number): number;
  clear(id: number): void;
}

/** Timers of the window, so that the fade also runs in a popout window. */
const WINDOW_TIMERS: FadeTimers = {
  set: (handler, ms) => window.setTimeout(handler, ms),
  clear: (id) => window.clearTimeout(id),
};

/**
 * A fade whose end is still to come (a pause that waits for its fade out).
 * Cancelling it clears the timer and settles the promise at once, so that
 * nobody waits for an end that will never come and a stale timer never acts
 * on a sound that was paused again, resumed or stopped in the meantime.
 */
export class PendingFade {
  private timer: number | undefined;
  private resolver: (() => void) | undefined;

  constructor(private readonly timers: FadeTimers = WINDOW_TIMERS) {}

  /** True while a fade waits for its end. */
  get active(): boolean {
    return this.resolver !== undefined;
  }

  /** Starts waiting. A fade already pending is cancelled first. */
  begin(): Promise<void> {
    this.cancel();
    return new Promise<void>((resolve) => {
      this.resolver = resolve;
    });
  }

  /** Runs `onEnd` after `ms`, then settles the promise. */
  after(ms: number, onEnd: () => void): void {
    if (this.timer !== undefined) this.timers.clear(this.timer);
    this.timer = this.timers.set(
      () => {
        this.timer = undefined;
        try {
          onEnd();
        } finally {
          this.end();
        }
      },
      Math.max(1, ms),
    );
  }

  /** Settles the promise. */
  end(): void {
    const resolve = this.resolver;
    this.resolver = undefined;
    resolve?.();
  }

  /** Drops the timer and settles the promise: `onEnd` never runs. */
  cancel(): void {
    if (this.timer !== undefined) {
      this.timers.clear(this.timer);
      this.timer = undefined;
    }
    this.end();
  }
}
