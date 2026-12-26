import { describe, expect, it } from 'vitest';
import {
  MAX_RECENTS,
  MAX_SCENE_NAME,
  addScene,
  cleanSceneName,
  dockPathsOf,
  emptyCollections,
  existingPaths,
  isFavorite,
  mergeDockPaths,
  newSceneId,
  pushRecent,
  removeScene,
  renameInCollections,
  renameScene,
  restoreDockEntries,
  sanitizeCollections,
  sanitizeScenes,
  sceneOf,
  toggleFavorite,
  type Collections,
} from '../util/collections';

describe('sanitizeCollections', () => {
  it('gives empty collections for anything that is not an object', () => {
    expect(sanitizeCollections(undefined)).toEqual(emptyCollections());
    expect(sanitizeCollections(null)).toEqual(emptyCollections());
    expect(sanitizeCollections([1, 2])).toEqual(emptyCollections());
    expect(sanitizeCollections('x')).toEqual(emptyCollections());
  });

  it('keeps the valid strings once each and drops the rest', () => {
    const out = sanitizeCollections({
      favorites: ['a.mp3', 'a.mp3', '', 3, null, 'b.mp3'],
      dockPaths: 'nope',
    });
    expect(out.favorites).toEqual(['a.mp3', 'b.mp3']);
    expect(out.dockPaths).toEqual([]);
  });

  it('caps the recents', () => {
    const many = Array.from({ length: 25 }, (_, i) => `s${i}.mp3`);
    expect(sanitizeCollections({ recents: many }).recents).toHaveLength(MAX_RECENTS);
  });
});

describe('sanitizeScenes', () => {
  it('drops entries without id, duplicate ids and entries without a list of sounds', () => {
    const out = sanitizeScenes([
      { id: 's1', name: 'Tavern', paths: ['a.mp3', 'b.mp3'] },
      { id: 's1', name: 'Again', paths: ['c.mp3'] },
      { id: '', name: 'No id', paths: ['c.mp3'] },
      { id: 's2', name: 'No list' },
      { id: 's3', name: 'Not a list', paths: 'a.mp3' },
      { id: '__proto__', name: 'Bad', paths: ['c.mp3'] },
      'text',
      null,
    ]);
    expect(out).toEqual([{ id: 's1', name: 'Tavern', paths: ['a.mp3', 'b.mp3'] }]);
  });

  it('keeps a scene that has no sound yet', () => {
    const scene = { id: 's1', name: 'Later', paths: [] };
    expect(sanitizeScenes([scene])).toEqual([scene]);
  });

  it('gives a name to a scene without one', () => {
    const out = sanitizeScenes([{ id: 's1', paths: ['a.mp3'] }]);
    expect(out[0]?.name).toBe('Scene 1');
  });

  it('returns an empty list when the value is not a list', () => {
    expect(sanitizeScenes({})).toEqual([]);
  });
});

describe('favourites and recents', () => {
  it('toggles a favourite on then off', () => {
    const on = toggleFavorite([], 'a.mp3');
    expect(isFavorite(on, 'a.mp3')).toBe(true);
    expect(toggleFavorite(on, 'a.mp3')).toEqual([]);
  });

  it('puts the last sound first and moves one that is already there', () => {
    expect(pushRecent(['a', 'b'], 'c')).toEqual(['c', 'a', 'b']);
    expect(pushRecent(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b']);
  });

  it('keeps at most the given number of recents', () => {
    const list = Array.from({ length: MAX_RECENTS }, (_, i) => `s${i}`);
    const next = pushRecent(list, 'new');
    expect(next).toHaveLength(MAX_RECENTS);
    expect(next[0]).toBe('new');
    expect(pushRecent(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a']);
    expect(pushRecent(['a'], 'b', 0)).toEqual([]);
  });

  it('hides the paths that no longer exist without touching the list', () => {
    const stored = ['a.mp3', 'gone.mp3'];
    expect(existingPaths(stored, (p) => p === 'a.mp3')).toEqual(['a.mp3']);
    expect(stored).toEqual(['a.mp3', 'gone.mp3']);
  });
});

describe('scenes', () => {
  it('adds a scene and gives it a unique id', () => {
    const one = addScene([], 'Tavern', ['a.mp3', 'b.mp3', 'a.mp3'], 100);
    expect(one).toEqual([{ id: 'scene-2s', name: 'Tavern', paths: ['a.mp3', 'b.mp3'] }]);
    const two = addScene(one, 'Storm', ['c.mp3'], 100);
    expect(two.map((s) => s.id)).toEqual(['scene-2s', 'scene-2s-2']);
  });

  it('never gives the id of a deleted scene to a new one', () => {
    const two = addScene(addScene([], 'A', ['a.mp3'], 1000), 'B', ['b.mp3'], 2000);
    const deletedId = two[1]?.id ?? '';
    const again = addScene(removeScene(two, deletedId), 'C', ['c.mp3'], 3000);
    expect(again.map((s) => s.id)).not.toContain(deletedId);
  });

  it('falls back to a valid id for a stamp that is not usable', () => {
    expect(newSceneId([], Number.NaN)).toMatch(/^scene-/);
    expect(newSceneId([], -5)).toBe('scene-0');
  });

  it('adds a scene that has no sound yet', () => {
    expect(addScene([], 'Empty', [], 0)).toEqual([{ id: 'scene-0', name: 'Empty', paths: [] }]);
  });

  it('uses a default name when the name is blank', () => {
    const out = addScene([], '   ', ['a.mp3']);
    expect(out[0]?.name).toBe('Scene 1');
  });

  it('renames and removes a scene', () => {
    const scenes = addScene([], 'Tavern', ['a.mp3']);
    const id = scenes[0]?.id ?? '';
    const renamed = renameScene(scenes, id, '  Inn  ');
    expect(sceneOf(renamed, id)?.name).toBe('Inn');
    expect(renameScene(scenes, id, '  ')[0]?.name).toBe('Tavern');
    expect(removeScene(renamed, id)).toEqual([]);
    expect(sceneOf(renamed, 'missing')).toBeUndefined();
  });

  it('limits the length of a name', () => {
    expect(cleanSceneName('x'.repeat(200), 'f')).toHaveLength(MAX_SCENE_NAME);
  });
});

describe('dock kept between sessions', () => {
  it('lists the paths of the rows once each', () => {
    expect(dockPathsOf([{ path: 'a' }, { path: 'b' }, { path: 'a' }])).toEqual(['a', 'b']);
  });

  it('restores stopped rows for the sounds the library holds', () => {
    const known = new Map([
      ['a.mp3', { name: 'A', loop: true, volume: 0.4 }],
      ['b.mp3', { name: 'B', loop: false, volume: 7 }],
    ]);
    const rows = restoreDockEntries(['a.mp3', 'gone.mp3', 'b.mp3', 'a.mp3'], (p) => known.get(p));
    expect(rows.map((r) => r.path)).toEqual(['a.mp3', 'b.mp3']);
    expect(rows.every((r) => r.state === 'stopped' && r.instances === 0)).toBe(true);
    expect(rows[0]).toMatchObject({ name: 'A', loop: true, volume: 0.4 });
    expect(rows[1]?.volume).toBe(1);
  });

  it('keeps the saved sounds the library does not hold when the dock is saved', () => {
    const exists = (path: string) => path !== 'offline.mp3';
    expect(mergeDockPaths(['a.mp3'], ['b.mp3', 'offline.mp3', 'a.mp3'], exists)).toEqual([
      'a.mp3',
      'offline.mp3',
    ]);
    expect(mergeDockPaths([], [], exists)).toEqual([]);
  });

  it('falls back to full volume when the volume is not a number', () => {
    const rows = restoreDockEntries(['a'], () => ({ name: 'A', loop: false, volume: Number.NaN }));
    expect(rows[0]?.volume).toBe(1);
  });
});

describe('renameInCollections', () => {
  const base: Collections = {
    favorites: ['Sounds/rain.mp3', 'Other/x.mp3'],
    recents: ['Sounds/rain.mp3'],
    scenes: [{ id: 'scene-1', name: 'S', paths: ['Sounds/rain.mp3', 'Sounds/sub/wind.mp3'] }],
    dockPaths: ['Sounds/sub/wind.mp3'],
  };

  it('follows a renamed file', () => {
    const { collections, changed } = renameInCollections(
      base,
      'Sounds/rain.mp3',
      'Sounds/storm.mp3',
      false,
    );
    expect(changed).toBe(true);
    expect(collections.favorites).toEqual(['Sounds/storm.mp3', 'Other/x.mp3']);
    expect(collections.scenes[0]?.paths[0]).toBe('Sounds/storm.mp3');
  });

  it('follows a renamed folder, including the sub folders', () => {
    const { collections } = renameInCollections(base, 'Sounds', 'Audio', true);
    expect(collections.favorites[0]).toBe('Audio/rain.mp3');
    expect(collections.scenes[0]?.paths).toEqual(['Audio/rain.mp3', 'Audio/sub/wind.mp3']);
    expect(collections.dockPaths).toEqual(['Audio/sub/wind.mp3']);
  });

  it('does not treat a file name as a folder prefix', () => {
    const { changed } = renameInCollections(base, 'Sound', 'Audio', true);
    expect(changed).toBe(false);
  });

  it('reports no change for an unknown path or an identical name', () => {
    expect(renameInCollections(base, 'nope.mp3', 'x.mp3', false).changed).toBe(false);
    expect(renameInCollections(base, 'a', 'a', false).changed).toBe(false);
  });

  it('never lists a sound twice after a rename', () => {
    const merged: Collections = { ...base, favorites: ['a.mp3', 'b.mp3'] };
    const { collections } = renameInCollections(merged, 'a.mp3', 'b.mp3', false);
    expect(collections.favorites).toEqual(['b.mp3']);
  });
});
