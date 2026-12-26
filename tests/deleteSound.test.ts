import { describe, expect, it } from 'vitest';

import {
  deleteRefusal,
  deleteSound,
  forgetSound,
  trashModeOf,
  type DeleteDeps,
} from '../util/deleteSound';

const collections = {
  favorites: ['a.mp3', 'b.mp3'],
  recents: ['a.mp3'],
  scenes: [
    { id: 's1', name: 'Only', paths: ['a.mp3'] },
    { id: 's2', name: 'Both', paths: ['b.mp3', 'a.mp3'] },
  ],
  dockPaths: ['a.mp3', 'b.mp3'],
};

function fake(over: Partial<DeleteDeps> = {}) {
  const calls: string[] = [];
  const deps: DeleteDeps = {
    writeBlocked: () => false,
    isPlaying: () => false,
    isDocked: () => false,
    exists: () => true,
    stillThere: () => true,
    trash: async (path) => void calls.push(`trash ${path}`),
    forget: async (path) => {
      calls.push(`forget ${path}`);
      return true;
    },
    ...over,
  };
  return { deps, calls };
}

describe('forgetSound', () => {
  it('takes the sound out of every list and keeps the emptied scene', () => {
    expect(forgetSound(collections, 'a.mp3')).toEqual({
      favorites: ['b.mp3'],
      recents: [],
      scenes: [
        { id: 's1', name: 'Only', paths: [] },
        { id: 's2', name: 'Both', paths: ['b.mp3'] },
      ],
      dockPaths: ['b.mp3'],
    });
  });
});

describe('trashModeOf', () => {
  it.each([
    ['none', 'permanent'],
    ['local', 'local'],
    ['system', 'system'],
    [undefined, 'system'],
  ])('%s -> %s', (option, mode) => {
    expect(trashModeOf(option)).toBe(mode);
  });
});

describe('deleteSound', () => {
  it('deletes the file, then forgets it', async () => {
    const { deps, calls } = fake();
    expect(await deleteSound(deps, 'a.mp3')).toEqual({ status: 'deleted', saved: true });
    expect(calls).toEqual(['trash a.mp3', 'forget a.mp3']);
  });

  it.each([
    ['blocked', { writeBlocked: () => true }],
    ['playing', { isPlaying: () => true }],
    ['docked', { isDocked: () => true }],
    ['gone', { exists: () => false }],
  ] as const)('changes nothing when %s', async (status, over) => {
    const { deps, calls } = fake(over);
    expect(await deleteSound(deps, 'a.mp3')).toEqual({ status });
    expect(calls).toEqual([]);
  });

  it('keeps the lists when the file could not be deleted', async () => {
    const { deps, calls } = fake({ trash: () => Promise.reject(new Error('locked')) });
    expect(await deleteSound(deps, 'a.mp3')).toEqual({ status: 'failed', message: 'locked' });
    expect(calls).toEqual([]);
  });

  it('still forgets the sound when the error comes after the file left the vault', async () => {
    const { deps, calls } = fake({
      stillThere: () => false,
      trash: () => Promise.reject(new Error('late')),
    });
    expect(await deleteSound(deps, 'a.mp3')).toEqual({ status: 'deleted', saved: true });
    expect(calls).toEqual(['forget a.mp3']);
  });

  it('tells beforehand why it would refuse', () => {
    expect(deleteRefusal(fake().deps, 'a.mp3')).toBeNull();
    expect(deleteRefusal(fake({ isPlaying: () => true }).deps, 'a.mp3')).toBe('playing');
  });

  it('says when the lists could not be written', async () => {
    const { deps } = fake({ forget: async () => false });
    expect(await deleteSound(deps, 'a.mp3')).toEqual({ status: 'deleted', saved: false });
  });
});
