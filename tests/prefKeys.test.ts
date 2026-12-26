import { describe, expect, it } from 'vitest';
import { isSettingPathAffected, renameKeys } from '../util/prefKeys';

describe('renameKeys', () => {
  it('moves a single file key', () => {
    const map: Record<string, number> = { 'vault:Sounds/a.mp3': 1, 'vault:Sounds/b.mp3': 2 };
    expect(renameKeys(map, 'vault:Sounds/a.mp3', 'vault:Sounds/c.mp3', false)).toBe(true);
    expect(map).toEqual({ 'vault:Sounds/c.mp3': 1, 'vault:Sounds/b.mp3': 2 });
  });

  it('moves a folder key and every key below it', () => {
    const map: Record<string, number> = {
      'vault:Sounds/Battle': 1,
      'vault:Sounds/Battle/a.mp3': 2,
      'vault:Sounds/Battle/sub/b.mp3': 3,
      'vault:Sounds/BattleAxe/c.mp3': 4,
      'vault:Other/d.mp3': 5,
    };
    expect(renameKeys(map, 'vault:Sounds/Battle', 'vault:Sounds/War', true)).toBe(true);
    expect(map).toEqual({
      'vault:Sounds/War': 1,
      'vault:Sounds/War/a.mp3': 2,
      'vault:Sounds/War/sub/b.mp3': 3,
      'vault:Sounds/BattleAxe/c.mp3': 4,
      'vault:Other/d.mp3': 5,
    });
  });

  it('does not treat a file rename as a folder rename', () => {
    const map: Record<string, number> = { 'vault:a': 1, 'vault:a/b': 2 };
    renameKeys(map, 'vault:a', 'vault:z', false);
    expect(map).toEqual({ 'vault:z': 1, 'vault:a/b': 2 });
  });

  it('never overwrites an existing target', () => {
    const map: Record<string, number> = { 'vault:a': 1, 'vault:b': 2 };
    expect(renameKeys(map, 'vault:a', 'vault:b', false)).toBe(false);
    expect(map).toEqual({ 'vault:a': 1, 'vault:b': 2 });
  });

  it('overwrites an empty target created by a lazy read', () => {
    const map: Record<string, object> = { 'vault:a': { loop: true }, 'vault:b': {} };
    expect(renameKeys(map, 'vault:a', 'vault:b', false)).toBe(true);
    expect(map).toEqual({ 'vault:b': { loop: true } });
  });

  it('never writes prototype keys', () => {
    const map: Record<string, number> = { a: 1 };
    expect(renameKeys(map, 'a', '__proto__', false)).toBe(false);
    expect(Object.getPrototypeOf(map)).toBe(Object.prototype);
  });

  it('does nothing for unknown keys and identical names', () => {
    const map: Record<string, number> = { 'vault:a': 1 };
    expect(renameKeys(map, 'vault:x', 'vault:y', true)).toBe(false);
    expect(renameKeys(map, 'vault:a', 'vault:a', false)).toBe(false);
  });

  it('leaves external keys alone when only vault keys are renamed', () => {
    const map: Record<string, number> = { 'external:Sounds/a.mp3': 1, 'vault:Sounds/a.mp3': 2 };
    renameKeys(map, 'vault:Sounds', 'vault:Audio', true);
    expect(map).toEqual({ 'external:Sounds/a.mp3': 1, 'vault:Audio/a.mp3': 2 });
  });
});

describe('isSettingPathAffected', () => {
  it('detects the folder itself and its ancestors', () => {
    expect(isSettingPathAffected('Soundbar', 'Soundbar')).toBe(true);
    expect(isSettingPathAffected('Audio/Soundbar', 'Audio')).toBe(true);
    expect(isSettingPathAffected('Audio/Soundbar/', 'Audio/')).toBe(true);
  });

  it('ignores siblings, descendants and empty settings', () => {
    expect(isSettingPathAffected('Soundbar', 'Soundbar2')).toBe(false);
    expect(isSettingPathAffected('Soundbar', 'Soundbar/Battle')).toBe(false);
    expect(isSettingPathAffected('', 'Soundbar')).toBe(false);
  });
});
