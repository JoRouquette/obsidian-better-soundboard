/**
 * Serialised, coalescing writer for data.json.
 * - schedule(): deferred write (slider drags, measured durations);
 * - flush(): write now (explicit validations, structural settings, unload);
 * - never two writes in parallel; the snapshot is taken when the write starts,
 *   so it always carries the latest in-memory state;
 * - errors are reported through onError and never reject;
 * - flushIfPending(): safety flush (hidden window, unload) that writes only when
 *   a deferred change is waiting, so an idle plugin never rewrites data.json.
 */
import type { TimerApi } from './rescanScheduler';

export interface DeferredWriterOptions {
  delayMs?: number;
  onError?: (error: unknown) => void;
}

export class DeferredWriter {
  private readonly delayMs: number;
  private timer: unknown = null;
  private tail: Promise<void> = Promise.resolve();
  private queued: Promise<void> | null = null;
  private disposed = false;
  private dirty = false;

  constructor(
    private readonly write: () => Promise<void>,
    private readonly timers: TimerApi,
    private readonly options: DeferredWriterOptions = {},
  ) {
    this.delayMs = options.delayMs ?? 2000;
  }

  /** Deferred write: the first request arms the timer, later ones ride on it. */
  schedule(): void {
    if (this.disposed) return;
    this.dirty = true;
    if (this.timer !== null) return;
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.delayMs);
  }

  /** Writes now. Resolves once the data requested before this call is written. */
  flush(): Promise<void> {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.queued) return this.queued;

    const run = async (): Promise<void> => {
      this.queued = null;
      this.dirty = false;
      try {
        await this.write();
      } catch (err) {
        this.options.onError?.(err);
      }
    };
    const next = this.tail.then(run);
    this.queued = next;
    this.tail = next;
    return next;
  }

  /** Writes now only if a deferred change has not been written yet. */
  flushIfPending(): Promise<void> {
    if (!this.dirty) return this.queued ?? this.tail;
    return this.flush();
  }

  /** True while a deferred change has not been written yet. */
  get hasPending(): boolean {
    return this.dirty;
  }

  /** Stops accepting deferred writes. Call flush() first to keep pending data. */
  dispose(): void {
    this.disposed = true;
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
