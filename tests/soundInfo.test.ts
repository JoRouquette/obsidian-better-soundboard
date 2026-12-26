import { describe, expect, it } from 'vitest';

import { formatBitrate, formatDay, formatSize } from '../util/soundInfo';

describe('formatSize', () => {
  it('writes kB below one MB and MB above', () => {
    expect(formatSize(2_000, 'en')).toMatch(/^2\skB$/);
    expect(formatSize(3_450_000, 'en')).toMatch(/^3\.5\sMB$/);
    expect(formatSize(3_450_000, 'fr')).toMatch(/^3,5\sMo$/);
  });

  it('does not write 1,000 kB just below one MB', () => {
    expect(formatSize(999_600, 'en')).toMatch(/^1\sMB$/);
  });

  it('never says 0 kB for a file that has something in it', () => {
    expect(formatSize(12, 'en')).toMatch(/^1\skB$/);
  });

  it.each([0, -1, Number.NaN])('says nothing for %s', (bytes) => {
    expect(formatSize(bytes, 'en')).toBe('');
  });
});

describe('formatBitrate', () => {
  it('divides the whole file by the duration', () => {
    expect(formatBitrate(1_600_000, 100, 'en')).toMatch(/^128\skb\/s$/);
  });

  it.each([
    [0, 10],
    [1000, 0],
    [1000, Number.NaN],
  ])('says nothing for %s bytes over %s s', (bytes, seconds) => {
    expect(formatBitrate(bytes, seconds, 'en')).toBe('');
  });
});

describe('formatDay', () => {
  it('writes the day in the language', () => {
    const time = new Date(2026, 11, 26, 12).getTime();
    expect(formatDay(time, 'en')).toBe('12/26/2026');
    expect(formatDay(time, 'fr')).toBe('26/12/2026');
  });

  it('says nothing for an unknown date', () => {
    expect(formatDay(0, 'en')).toBe('');
  });
});
