import { describe, expect, it } from 'vitest';
import {
  bandOptions,
  classificationHelp,
  normalizeClassification,
  parseDefaultBand,
} from '../util/soundClassification';
import type { UserBand } from '../util/bands';

const bands: UserBand[] = [
  { id: 'b1', name: 'Tavern', type: 'ambience', volume: 0.5 },
  { id: 'b2', name: 'Boss', type: 'music', volume: 1 },
];

describe('parseDefaultBand', () => {
  it('reads the three default bands', () => {
    expect(parseDefaultBand('music')).toBe('music');
    expect(parseDefaultBand('ambience')).toBe('ambience');
    expect(parseDefaultBand('effect')).toBe('effect');
  });

  it('reads anything else as no band', () => {
    expect(parseDefaultBand('')).toBeUndefined();
    expect(parseDefaultBand('b1')).toBeUndefined();
    expect(parseDefaultBand(undefined)).toBeUndefined();
  });
});

describe('bandOptions', () => {
  it('lists the default bands with their names, effect first as the fallback', () => {
    expect(bandOptions(bands).defaults).toEqual([
      { value: 'effect', label: 'Effect' },
      { value: 'ambience', label: 'Ambience' },
      { value: 'music', label: 'Music' },
    ]);
  });

  it('offers no overwrite first, then each band of the user', () => {
    expect(bandOptions(bands).overwrites).toEqual([
      { value: '', label: 'None' },
      { value: 'b1', label: 'Tavern' },
      { value: 'b2', label: 'Boss' },
    ]);
  });

  it('offers only no overwrite without any band of the user', () => {
    expect(bandOptions([]).overwrites).toEqual([{ value: '', label: 'None' }]);
  });
});

describe('normalizeClassification', () => {
  it('keeps a valid default band and a known overwrite', () => {
    expect(normalizeClassification({ band: 'music', overwrite: 'b1' }, bands)).toEqual({
      band: 'music',
      overwrite: 'b1',
    });
  });

  it('stores the effect default as no band', () => {
    expect(normalizeClassification({ band: 'effect', overwrite: undefined }, bands)).toEqual({
      band: undefined,
      overwrite: undefined,
    });
  });

  it('drops an overwrite that no band of the user matches', () => {
    expect(normalizeClassification({ band: 'music', overwrite: 'gone' }, bands)).toEqual({
      band: 'music',
      overwrite: undefined,
    });
  });

  it('drops an empty overwrite', () => {
    expect(normalizeClassification({ band: 'ambience', overwrite: '' }, bands)).toEqual({
      band: 'ambience',
      overwrite: undefined,
    });
  });
});

describe('classificationHelp', () => {
  it('is empty without an overwrite', () => {
    expect(classificationHelp(undefined, bands)).toBe('');
    expect(classificationHelp('', bands)).toBe('');
  });

  it('says the overwrite replaces the default band for behaviour and volume', () => {
    expect(classificationHelp('b1', bands)).toBe(
      'The band Tavern replaces the default band for the behaviour and the volume of this sound.',
    );
  });

  it('says when the band is gone', () => {
    expect(classificationHelp('gone', bands)).toBe(
      'This overwrite band no longer exists: the default band applies.',
    );
  });
});
