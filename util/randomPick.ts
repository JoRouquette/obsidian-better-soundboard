/**
 * Random pick without repeat. Pure module: the random source is given by the
 * caller, so the choice can be tested.
 *
 * `played` is the memory of one scope (a folder or a tag). A sound does not
 * come back before every sound of the scope has played; then the memory
 * starts again, and the sound that just played does not come first.
 *
 * `unavailable` holds sounds that cannot start now (a music already in the
 * dock). They are skipped for this pick but stay in the memory: a sound that
 * played is never forgotten because it is still playing.
 */

export interface RandomPick {
  path: string;
  /** The memory to keep for the next pick. */
  played: string[];
}

export function nextRandom(
  candidates: readonly string[],
  played: readonly string[],
  random: () => number,
  unavailable: readonly string[] = [],
): RandomPick | undefined {
  const unique = candidates.filter((path, i) => candidates.indexOf(path) === i);
  const available = unique.filter((path) => !unavailable.includes(path));
  if (available.length === 0) return undefined;

  let memory = played.filter((path) => unique.includes(path));
  let pool = available.filter((path) => !memory.includes(path));
  if (pool.length === 0) {
    // Every sound played: start again, but not with the sound that just played.
    const last = memory[memory.length - 1];
    memory = [];
    pool = available.length > 1 ? available.filter((path) => path !== last) : available;
  }

  const r = random();
  const index = Math.min(
    pool.length - 1,
    Math.max(0, Math.floor(Number.isFinite(r) ? r * pool.length : 0)),
  );
  const path = pool[index] ?? available[0] ?? '';
  return { path, played: [...memory, path] };
}
