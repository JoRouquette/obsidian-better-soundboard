/**
 * Deleting a sound file, step by step. Pure module (no Obsidian API): what it
 * needs from the plugin is injected, so tests use fakes.
 */
import type { Collections } from './collections';

/** Where Obsidian sends a deleted file, from its "Deleted files" setting. */
export type TrashMode = 'system' | 'local' | 'permanent' | 'unknown';

export function trashModeOf(option: unknown): TrashMode {
  if (option === 'none') return 'permanent';
  return option === 'local' ? 'local' : 'system';
}

/** The lists without the sound. A scene stays, even without any sound left. */
export function forgetSound(collections: Collections, path: string): Collections {
  const without = (list: readonly string[]) => list.filter((entry) => entry !== path);
  return {
    favorites: without(collections.favorites),
    recents: without(collections.recents),
    scenes: collections.scenes.map((scene) => ({ ...scene, paths: without(scene.paths) })),
    dockPaths: without(collections.dockPaths),
  };
}

export type DeleteOutcome =
  /** `saved` is false when the file is gone but the lists could not be written. */
  | { status: 'deleted'; saved: boolean }
  /** Nothing was changed. */
  | { status: 'blocked' | 'playing' | 'docked' | 'gone' }
  | { status: 'failed'; message: string };

export interface DeleteDeps {
  /** A change to the lists would not be kept. */
  writeBlocked(): boolean;
  isPlaying(path: string): boolean;
  isDocked(path: string): boolean;
  exists(path: string): boolean;
  /** The file is still in the vault, whatever else would refuse the deletion. */
  stillThere(path: string): boolean;
  trash(path: string): Promise<void>;
  /** Takes the sound out of the lists and writes them; false when the write failed. */
  forget(path: string): Promise<boolean>;
}

export type DeleteRefusal = 'blocked' | 'playing' | 'docked' | 'gone';

/** Why the sound cannot be deleted now, or null. Asked before the question and after it. */
export function deleteRefusal(deps: DeleteDeps, path: string): DeleteRefusal | null {
  if (deps.writeBlocked()) return 'blocked';
  if (deps.isPlaying(path)) return 'playing';
  if (deps.isDocked(path)) return 'docked';
  return deps.exists(path) ? null : 'gone';
}

/** Checks, deletes the file, then forgets it. The lists change only once the file is gone. */
export async function deleteSound(deps: DeleteDeps, path: string): Promise<DeleteOutcome> {
  const refusal = deleteRefusal(deps, path);
  if (refusal !== null) return { status: refusal };
  try {
    await deps.trash(path);
  } catch (err) {
    // A failure after the file has left the vault still has to clean the lists.
    if (deps.stillThere(path)) {
      return { status: 'failed', message: err instanceof Error ? err.message : String(err) };
    }
    console.error('Better Soundboard: the deletion reported an error:', path, err);
  }
  try {
    return { status: 'deleted', saved: await deps.forget(path) };
  } catch (err) {
    console.error('Better Soundboard: could not forget the deleted sound:', path, err);
    return { status: 'deleted', saved: false };
  }
}
