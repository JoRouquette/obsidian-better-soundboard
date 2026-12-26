import { describe, expect, it } from 'vitest';
import { bottomInset, type Box } from '../util/bottomInset';

const panel: Box = { left: 0, right: 300, top: 0, bottom: 900 };

describe('bottomInset', () => {
  it('is zero without a bar', () => {
    expect(bottomInset(panel, null)).toBe(0);
  });

  it('is the height of a bar that covers the bottom of the panel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: 876, bottom: 900 })).toBe(24);
  });

  it('is zero when the bar sits below the panel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: 900, bottom: 924 })).toBe(0);
  });

  it('counts only the part of the bar that overlaps the panel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: 890, bottom: 930 })).toBe(10);
  });

  it('is zero when the bar is beside the panel', () => {
    expect(bottomInset(panel, { left: 300, right: 1200, top: 876, bottom: 900 })).toBe(0);
    expect(bottomInset(panel, { left: -400, right: 0, top: 876, bottom: 900 })).toBe(0);
  });

  it('is zero for a hidden bar (an empty box)', () => {
    expect(bottomInset(panel, { left: 0, right: 0, top: 0, bottom: 0 })).toBe(0);
  });

  it('is zero when the bar is above the panel', () => {
    expect(bottomInset({ ...panel, top: 100 }, { left: 0, right: 1200, top: 0, bottom: 40 })).toBe(
      0,
    );
  });

  it('never exceeds the height of the panel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: -50, bottom: 950 })).toBe(900);
  });

  it('rounds a fractional overlap up to a whole pixel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: 876.6, bottom: 900.6 })).toBe(24);
    expect(bottomInset(panel, { left: 0, right: 1200, top: 899.8, bottom: 923.8 })).toBe(1);
  });

  it('is zero for a bar that floats in the middle or at the top of the panel', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: 100, bottom: 140 })).toBe(0);
    expect(bottomInset(panel, { left: 0, right: 1200, top: 0, bottom: 40 })).toBe(0);
  });

  it('is zero when a coordinate is not a number', () => {
    expect(bottomInset(panel, { left: 0, right: 1200, top: Number.NaN, bottom: 900 })).toBe(0);
  });
});
