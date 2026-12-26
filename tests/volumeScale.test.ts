import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n';
import {
  VOLUME_MARKS,
  VOLUME_MAX,
  VOLUME_MIN,
  clampPercent,
  parsePercentInput,
  percentToVolume,
  resolveFieldInput,
  volumeLabel,
  volumeToPercent,
} from '../util/volumeScale';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

describe('VOLUME_MARKS', () => {
  it('are the quarters of the scale, all within its bounds', () => {
    expect([...VOLUME_MARKS]).toEqual([0, 25, 50, 75, 100]);
    for (const mark of VOLUME_MARKS) {
      expect(mark).toBeGreaterThanOrEqual(VOLUME_MIN);
      expect(mark).toBeLessThanOrEqual(VOLUME_MAX);
    }
  });
});
describe('volumeToPercent', () => {
  it.each([
    [0, 0],
    [1, 100],
    [0.5, 50],
    [0.45, 45],
    [0.756, 76],
    [0.005, 1],
    [0.004, 1],
    [0.0001, 1],
    [Number.MIN_VALUE, 1],
    // The rounding follows the float: 0.145 * 100 is 14.499999999999998.
    [0.145, 14],
    [0.994, 99],
    [0.995, 100],
    [-1, 0],
    [-0.0001, 0],
    [2, 100],
    [1.0001, 100],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 100],
    [Number.NEGATIVE_INFINITY, 0],
  ])('%s gives %s', (volume, percent) => {
    expect(volumeToPercent(volume)).toBe(percent);
  });
});

describe('clampPercent', () => {
  it.each([
    [0, 0],
    [100, 100],
    [42, 42],
    [42.4, 42],
    [42.5, 43],
    [-3, 0],
    [120, 100],
    [100.4, 100],
    [-0.4, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 100],
    [Number.NEGATIVE_INFINITY, 0],
  ])('%s gives %s', (value, percent) => {
    expect(clampPercent(value)).toBe(percent);
  });
});

describe('percentToVolume', () => {
  it.each([
    [0, 0],
    [100, 1],
    [50, 0.5],
    [45, 0.45],
    [-5, 0],
    [150, 1],
    [Number.NaN, 0],
  ])('%s gives %s', (percent, volume) => {
    expect(percentToVolume(percent)).toBe(volume);
  });

  it('gives percent / 100 for whole percentages', () => {
    for (const percent of [0, 45, 50, 100]) {
      expect(percentToVolume(percent)).toBe(percent / 100);
    }
  });

  it('rounds a fraction of a percent first', () => {
    expect(percentToVolume(33.4)).toBeCloseTo(0.33, 10);
  });
  it('returns to the same whole percent for every value of the scale', () => {
    for (let percent = VOLUME_MIN; percent <= VOLUME_MAX; percent += 1) {
      expect(volumeToPercent(percentToVolume(percent))).toBe(percent);
    }
  });
});

describe('volumeLabel', () => {
  it.each([
    [0, 'Muted'],
    [1, '1 %'],
    [45, '45 %'],
    [100, '100 %'],
    [-5, 'Muted'],
    [250, '100 %'],
    [Number.NaN, 'Muted'],
    [0.4, 'Muted'],
    [0.6, '1 %'],
  ])('%s reads %s', (percent, text) => {
    expect(volumeLabel(percent)).toBe(text);
  });

  it('reads Muet in French and keeps the percentage', () => {
    setLocale('fr');
    expect(volumeLabel(0)).toBe('Muet');
    expect(volumeLabel(45)).toBe('45 %');
  });
});

describe('parsePercentInput', () => {
  it.each([
    ['50', 50],
    ['50 %', 50],
    ['50%', 50],
    ['  50  ', 50],
    [' 50 % ', 50],
    ['0', 0],
    ['100', 100],
    ['007', 7],
    ['120', 100],
    ['-3', 0],
    ['+20', 20],
    ['7,5', 8],
    ['7.4', 7],
    ['7.5', 8],
    ['99.5', 100],
    ['7.55', 8],
    ['12,345', 12],
    ['0.4', 0],
    ['0.5', 1],
    ['-0.5', 0],
    ['50\u202f%', 50],
    ['9'.repeat(400), 100],
  ])('%j reads %s', (text, percent) => {
    expect(parsePercentInput(text)).toBe(percent);
  });

  it.each([
    [''],
    ['   '],
    ['%'],
    ['abc'],
    ['50 abc'],
    ['abc 50'],
    ['5 0'],
    ['%50'],
    ['50 %%'],
    ['1e2'],
    ['--3'],
    ['7,'],
    [',5'],
    ['Infinity'],
    ['NaN'],
    ['5,0,1'],
    ['+-3'],
    ['5.'],
  ])('%j is unreadable', (text) => {
    expect(parsePercentInput(text)).toBeUndefined();
  });
});

describe('resolveFieldInput', () => {
  it.each([
    [50, '50', { action: 'keep' }],
    [50, '50 %', { action: 'keep' }],
    [50, '50,4', { action: 'keep' }],
    [50, 'abc', { action: 'keep' }],
    [50, '', { action: 'keep' }],
    [50, '150', { action: 'set', percent: 100 }],
    [50, '0', { action: 'set', percent: 0 }],
    [50, '-3', { action: 'set', percent: 0 }],
    [50, '51', { action: 'set', percent: 51 }],
    [0, '0', { action: 'keep' }],
    [100, '999', { action: 'keep' }],
    [Number.NaN, '0', { action: 'keep' }],
    [250, '100', { action: 'keep' }],
  ])('%s with %j gives %j', (current, raw, decision) => {
    expect(resolveFieldInput(current, raw)).toEqual(decision);
  });
});
