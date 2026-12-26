/**
 * Pure state of the sidebar dock: the sounds the user started from the list.
 * No DOM and no engine here, so every rule can be unit tested.
 */

export type DockPlayState = 'playing' | 'paused' | 'stopped' | 'ended';

export interface DockEntry {
  path: string;
  name: string;
  state: DockPlayState;
  loop: boolean;
  /** Linear volume between 0 and 1. */
  volume: number;
  /** Playbacks of the sound that are running or paused: an effect can overlap itself. */
  instances: number;
}

export interface DockEngineEvent {
  type: 'start' | 'stop' | 'pause' | 'resume';
  filePath: string;
  reason?: 'ended' | 'stopped';
}

export interface DockNewEntry {
  path: string;
  name: string;
  loop?: boolean;
  volume?: number;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

export function hasEntry(entries: readonly DockEntry[], path: string): boolean {
  return entries.some((entry) => entry.path === path);
}

function update(
  entries: readonly DockEntry[],
  path: string,
  change: (entry: DockEntry) => DockEntry,
): DockEntry[] {
  return entries.map((entry) => (entry.path === path ? change(entry) : entry));
}

/**
 * Adds a sound to the dock, or marks the existing entry as playing again.
 * A sound never appears twice: the entry keeps its place and its settings.
 */
export function addEntry(entries: readonly DockEntry[], added: DockNewEntry): DockEntry[] {
  if (hasEntry(entries, added.path)) {
    return update(entries, added.path, (entry) => ({ ...entry, state: 'playing' }));
  }
  return [
    ...entries,
    {
      path: added.path,
      name: added.name,
      state: 'playing',
      loop: added.loop ?? false,
      volume: clampVolume(added.volume ?? 1),
      instances: 1,
    },
  ];
}

/** Removes one entry (the close button of its row). */
export function closeEntry(entries: readonly DockEntry[], path: string): DockEntry[] {
  return entries.filter((entry) => entry.path !== path);
}

/** Empties the dock (its own button). Stopping all sounds never calls this. */
export function clearEntries(): DockEntry[] {
  return [];
}

export function setLoop(entries: readonly DockEntry[], path: string, loop: boolean): DockEntry[] {
  return update(entries, path, (entry) => ({ ...entry, loop }));
}

export function setVolume(
  entries: readonly DockEntry[],
  path: string,
  volume: number,
): DockEntry[] {
  return update(entries, path, (entry) => ({ ...entry, volume: clampVolume(volume) }));
}

/**
 * Applies an engine event. A sound that is not in the dock is ignored: only a
 * click in the list adds an entry. A finished sound stays, in the "ended" state.
 */
export function applyEvent(entries: readonly DockEntry[], event: DockEngineEvent): DockEntry[] {
  if (!hasEntry(entries, event.filePath)) return [...entries];
  switch (event.type) {
    case 'start':
    case 'resume':
      return update(entries, event.filePath, (entry) => ({ ...entry, state: 'playing' }));
    case 'pause':
      return update(entries, event.filePath, (entry) => ({ ...entry, state: 'paused' }));
    case 'stop':
      return update(entries, event.filePath, (entry) => ({
        ...entry,
        state: event.reason === 'ended' ? 'ended' : 'stopped',
      }));
  }
}

/**
 * True when the loop button changes a sound that is running or paused. On a
 * stopped or finished row the choice is kept for the next start.
 */
export function loopAppliesNow(entry: DockEntry): boolean {
  return entry.state === 'playing' || entry.state === 'paused';
}

/** What the play/pause button of a row must do next. */
export type DockToggleAction = 'pause' | 'resume' | 'restart';

export function toggleAction(entry: DockEntry): DockToggleAction {
  if (entry.state === 'playing') return 'pause';
  if (entry.state === 'paused') return 'resume';
  return 'restart';
}

/**
 * Applies an engine event with the number of playbacks of the sound that are
 * left once the event happened. A stop with other playbacks still running
 * leaves the row as it is: only a sound with no playback left is stopped.
 */
export function applyEventWithInstances(
  entries: readonly DockEntry[],
  event: DockEngineEvent,
  remaining: number,
  allPaused = false,
): DockEntry[] {
  if (!hasEntry(entries, event.filePath)) return [...entries];
  const count = Math.max(0, Math.floor(Number.isFinite(remaining) ? remaining : 0));
  // A stop with other playbacks left: the row shows what those do (all paused, or playing).
  const next =
    event.type === 'stop' && count > 0
      ? update(entries, event.filePath, (entry) => ({
          ...entry,
          state: allPaused ? 'paused' : 'playing',
        }))
      : applyEvent(entries, event);
  return update(next, event.filePath, (entry) => ({ ...entry, instances: count }));
}

/** Name shown for a path: the file name without its extension. */
function nameOfPath(path: string): string {
  const file = path.split('/').pop() ?? path;
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(0, dot) : file;
}

/**
 * Follows a renamed or moved sound (or folder) so a dock row keeps pointing at its
 * file. A row whose new path is already in the dock is dropped.
 */
export function renameEntries(
  entries: readonly DockEntry[],
  oldPath: string,
  newPath: string,
  isFolder: boolean,
): DockEntry[] {
  if (oldPath === newPath) return [...entries];
  const out: DockEntry[] = [];
  for (const entry of entries) {
    let target: string | undefined;
    if (entry.path === oldPath) target = newPath;
    else if (isFolder && entry.path.startsWith(`${oldPath}/`)) {
      target = `${newPath}${entry.path.slice(oldPath.length)}`;
    }
    if (target === undefined) {
      out.push(entry);
      continue;
    }
    if (
      out.some((other) => other.path === target) ||
      entries.some((other) => other.path === target)
    )
      continue;
    out.push({ ...entry, path: target, name: nameOfPath(target) });
  }
  return out;
}
