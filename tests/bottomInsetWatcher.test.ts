import type { Workspace } from 'obsidian';
import { describe, expect, it, vi } from 'vitest';
import BottomInsetWatcher from '../ui/BottomInsetWatcher';

function setup(barTop: number) {
  const disconnect = vi.fn();
  const properties = new Map<string, string>();
  const bar = {
    getBoundingClientRect: () => ({ left: 0, right: 800, top: barTop, bottom: barTop + 24 }),
  };
  const el = {
    win: {
      ResizeObserver: class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = disconnect;
      },
    },
    doc: { querySelector: () => bar },
    style: {
      setProperty: (name: string, value: string) => properties.set(name, value),
      removeProperty: (name: string) => properties.delete(name),
    },
    getBoundingClientRect: () => ({ left: 0, right: 800, top: 0, bottom: 600 }),
  };
  const watcher = new BottomInsetWatcher(
    el as unknown as HTMLElement,
    { on: () => ({}) } as unknown as Workspace,
  );
  return { watcher, properties, disconnect };
}

describe('bottom inset of a view', () => {
  it('hands to the stylesheet what the bar covers, and takes it back when unloaded', () => {
    const { watcher, properties, disconnect } = setup(576);

    watcher.onload();
    expect(properties.get('--bsb-bottom-inset')).toBe('24px');

    watcher.onunload();
    expect(properties.has('--bsb-bottom-inset')).toBe(false);
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
