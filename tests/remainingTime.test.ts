import { describe, expect, it } from 'vitest';
import { formatRemaining, remainingSeconds } from '../util/remainingTime';

describe('remainingSeconds', () => {
  it('is the length minus what played', () => {
    expect(remainingSeconds(10, 100)).toBe(90);
  });

  it('never goes below zero', () => {
    expect(remainingSeconds(120, 100)).toBe(0);
  });

  it('ignores a negative elapsed time', () => {
    expect(remainingSeconds(-5, 100)).toBe(100);
  });

  it('is unknown without a usable length', () => {
    expect(remainingSeconds(1, 0)).toBeNull();
    expect(remainingSeconds(1, Number.NaN)).toBeNull();
    expect(remainingSeconds(Number.NaN, 10)).toBeNull();
    expect(remainingSeconds(1, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('formatRemaining', () => {
  it('shows minutes and two digits of seconds', () => {
    expect(formatRemaining(65)).toBe('1:05');
    expect(formatRemaining(600)).toBe('10:00');
    expect(formatRemaining(0)).toBe('0:00');
  });

  it('rounds up, so 0:00 only shows when nothing is left', () => {
    expect(formatRemaining(0.2)).toBe('0:01');
    expect(formatRemaining(59.01)).toBe('1:00');
  });

  it('treats a negative value as zero', () => {
    expect(formatRemaining(-4)).toBe('0:00');
  });
});
