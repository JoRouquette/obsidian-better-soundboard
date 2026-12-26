/**
 * Preference keys follow the files they describe. Pure module.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** A lazily created `{}` preference entry holds nothing worth protecting. */
function isEmptyEntry(value: unknown): boolean {
  return typeof value === 'object' && value !== null && Object.keys(value).length === 0;
}

export function normalizeKeyPath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

/**
 * Moves `oldKey` to `newKey` in `map`. For a folder, every key below it moves
 * too. An existing non-empty target is never overwritten. Returns true if anything moved.
 */
export function renameKeys<T>(
  map: Record<string, T>,
  oldKey: string,
  newKey: string,
  isFolder: boolean,
): boolean {
  if (oldKey === newKey) return false;

  const moves: Array<[string, string]> = [];
  for (const key of Object.keys(map)) {
    if (key === oldKey) {
      moves.push([key, newKey]);
    } else if (isFolder && key.startsWith(`${oldKey}/`)) {
      moves.push([key, newKey + key.slice(oldKey.length)]);
    }
  }

  let changed = false;
  for (const [from, to] of moves) {
    if (FORBIDDEN_KEYS.has(to)) continue;
    if (Object.prototype.hasOwnProperty.call(map, to) && !isEmptyEntry(map[to])) continue;
    map[to] = map[from];
    delete map[from];
    changed = true;
  }
  return changed;
}

/** True when the renamed folder is, or contains, the folder a setting points to. */
export function isSettingPathAffected(settingPath: string, renamedFolder: string): boolean {
  const setting = normalizeKeyPath(settingPath);
  const folder = normalizeKeyPath(renamedFolder);
  if (!setting || !folder) return false;
  return setting === folder || setting.startsWith(`${folder}/`);
}
