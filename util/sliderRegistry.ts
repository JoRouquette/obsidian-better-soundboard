/**
 * Sliders registered by one view, keyed by sound path, so a volume change can
 * be mirrored on every slider of the same sound. Owned by the view: the view
 * clears it before each render and on close, so nothing accumulates.
 */
export interface SliderLike {
  isConnected: boolean;
  value: string;
}

export class SliderRegistry<T extends SliderLike = SliderLike> {
  private readonly byPath = new Map<string, Set<T>>();

  register(path: string, slider: T): void {
    if (!path) return;
    let set = this.byPath.get(path);
    if (!set) {
      set = new Set();
      this.byPath.set(path, set);
    }
    set.add(slider);
  }

  clear(): void {
    this.byPath.clear();
  }

  get size(): number {
    let n = 0;
    for (const set of this.byPath.values()) n += set.size;
    return n;
  }

  /** Mirrors `volume` on every live slider of `path`, except `source`. */
  sync(path: string, volume: number, source?: T): void {
    const set = this.byPath.get(path);
    if (!set) return;

    for (const slider of Array.from(set)) {
      if (!slider.isConnected) {
        set.delete(slider);
        continue;
      }
      if (slider === source) continue;
      slider.value = String(volume);
    }

    if (set.size === 0) this.byPath.delete(path);
  }
}
