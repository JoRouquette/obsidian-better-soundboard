import { describe, expect, it } from 'vitest';
import { nextRandom } from '../util/randomPick';

/** A random source that returns the given values in turn. */
function sequence(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}

describe('nextRandom', () => {
  it('returns nothing for an empty scope', () => {
    expect(nextRandom([], [], () => 0.5)).toBeUndefined();
  });

  it('picks among the sounds that did not play yet', () => {
    const pick = nextRandom(['a', 'b', 'c'], ['a'], () => 0);
    expect(pick?.path).toBe('b');
    expect(pick?.played).toEqual(['a', 'b']);
  });

  it('never repeats a sound before every sound has played', () => {
    const candidates = ['a', 'b', 'c', 'd'];
    const random = sequence(0.9, 0.1, 0.5, 0.3);
    let played: string[] = [];
    const seen: string[] = [];
    for (let i = 0; i < candidates.length; i++) {
      const pick = nextRandom(candidates, played, random);
      seen.push(pick?.path ?? '');
      played = pick?.played ?? [];
    }
    expect([...seen].sort()).toEqual(candidates);
  });

  it('starts again once every sound has played, without the last one first', () => {
    const pick = nextRandom(['a', 'b', 'c'], ['a', 'b', 'c'], () => 0);
    expect(pick?.path).toBe('a');
    expect(pick?.played).toEqual(['a']);
    const again = nextRandom(['a', 'b', 'c'], ['c', 'a', 'b'], () => 0.99);
    expect(again?.path).not.toBe('b');
    expect(again?.played).toHaveLength(1);
  });

  it('repeats the only sound of a scope', () => {
    expect(nextRandom(['a'], ['a'], () => 0.7)?.path).toBe('a');
  });

  it('ignores played sounds that left the scope and duplicate candidates', () => {
    const pick = nextRandom(['a', 'a', 'b'], ['gone', 'a'], () => 0);
    expect(pick?.path).toBe('b');
    expect(pick?.played).toEqual(['a', 'b']);
  });

  it('remembers a sound that played even while it cannot start again', () => {
    const all = ['a', 'b', 'c'];
    // a played and is still in the dock: b then c are drawn, a does not come back first.
    const first = nextRandom(all, ['a'], () => 0, ['a']);
    expect(first?.path).toBe('b');
    expect(first?.played).toEqual(['a', 'b']);
    const second = nextRandom(all, first?.played ?? [], () => 0, []);
    expect(second?.path).toBe('c');
  });

  it('returns nothing when every sound of the scope is unavailable', () => {
    expect(nextRandom(['a', 'b'], [], () => 0, ['a', 'b'])).toBeUndefined();
  });

  it('copes with a random source that misbehaves', () => {
    expect(nextRandom(['a', 'b'], [], () => Number.NaN)?.path).toBe('a');
    expect(nextRandom(['a', 'b'], [], () => 1)?.path).toBe('b');
    expect(nextRandom(['a', 'b'], [], () => -3)?.path).toBe('a');
  });
});
