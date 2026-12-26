import { describe, expect, it } from 'vitest';
import { singleFadeOutMs, startFadeInMs, stopAllFadeOutMs } from '../util/fades';

const SETTINGS = { defaultFadeInMs: 3000, defaultFadeOutMs: 3000, stopAllFadeOutMs: 400 };

describe('fades', () => {
  it('fades an ambience in with the default value', () => {
    expect(startFadeInMs(true, SETTINGS)).toBe(3000);
  });

  it('starts any other sound at once', () => {
    expect(startFadeInMs(false, SETTINGS)).toBe(0);
  });

  it('stops everything with the short Stop all fade, not the 3 s default', () => {
    expect(stopAllFadeOutMs(SETTINGS)).toBe(400);
    expect(stopAllFadeOutMs(SETTINGS)).toBeLessThan(singleFadeOutMs(SETTINGS));
  });

  it('keeps the single fade out for pause, close and clear', () => {
    expect(singleFadeOutMs(SETTINGS)).toBe(3000);
  });

  it('never returns a negative or invalid duration', () => {
    const bad = { defaultFadeInMs: -1, defaultFadeOutMs: Number.NaN, stopAllFadeOutMs: -50 };
    expect(startFadeInMs(true, bad)).toBe(0);
    expect(singleFadeOutMs(bad)).toBe(0);
    expect(stopAllFadeOutMs(bad)).toBe(0);
  });
});
