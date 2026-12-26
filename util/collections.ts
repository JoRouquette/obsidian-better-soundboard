/**
 * Favourites, recent sounds, scenes and the sounds kept in the dock between
 * two sessions. Pure module (no Obsidian API): every rule can be unit tested.
 *
 * Paths are the plain library paths, as the sidebar shows them. A path that
 * no longer exists is hidden by the views but never removed here: only the
 * user removes a favourite or a scene.
 */

import type { DockEntry } from './dockState';
import { tr } from '../i18n';

export const MAX_RECENTS = 10;
export const MAX_SCENE_NAME = 60;

export interface Scene {
  id: string;
  name: string;
  /** Sounds of the scene, in the order they start. */
  paths: string[];
}

export interface Collections {
  favorites: string[];
  recents: string[];
  scenes: Scene[];
  /** Rows of the dock, restored as stopped rows at the next start. */
  dockPaths: string[];
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function emptyCollections(): Collections {
  return { favorites: [], recents: [], scenes: [], dockPaths: [] };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Keeps the non-empty strings, once each, in their order. */
function cleanPathList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items: unknown[] = raw;
  const out: string[] = [];
  for (const item of items) {
    if (typeof item === 'string' && item !== '' && !out.includes(item)) out.push(item);
  }
  return out;
}

/** Trimmed, limited in length; an empty name gets the fallback. */
export function cleanSceneName(name: string, fallback: string): string {
  const trimmed = name.trim().slice(0, MAX_SCENE_NAME).trim();
  return trimmed === '' ? fallback : trimmed;
}

/** Reads the scenes of data.json: bad entries are dropped, ids stay unique. */
export function sanitizeScenes(raw: unknown): Scene[] {
  if (!Array.isArray(raw)) return [];
  const items: unknown[] = raw;
  const out: Scene[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const { id, name } = item;
    if (typeof id !== 'string' || id === '' || FORBIDDEN_KEYS.has(id)) continue;
    if (out.some((scene) => scene.id === id)) continue;
    // A scene may hold no sound yet; an entry without a list of sounds is not a scene.
    if (!Array.isArray(item.paths)) continue;
    const paths = cleanPathList(item.paths);
    out.push({
      id,
      name: cleanSceneName(
        typeof name === 'string' ? name : '',
        tr('scenes.defaultName', { n: out.length + 1 }),
      ),
      paths,
    });
  }
  return out;
}

/** Turns whatever data.json holds into valid collections. */
export function sanitizeCollections(raw: unknown): Collections {
  if (!isRecord(raw)) return emptyCollections();
  return {
    favorites: cleanPathList(raw.favorites),
    recents: cleanPathList(raw.recents).slice(0, MAX_RECENTS),
    scenes: sanitizeScenes(raw.scenes),
    dockPaths: cleanPathList(raw.dockPaths),
  };
}

// ===== Favourites and recents =====

export function isFavorite(favorites: readonly string[], path: string): boolean {
  return favorites.includes(path);
}

/** Adds the sound to the favourites, or removes it when it is already there. */
export function toggleFavorite(favorites: readonly string[], path: string): string[] {
  return isFavorite(favorites, path)
    ? favorites.filter((entry) => entry !== path)
    : [...favorites, path];
}

/** The sound goes first; a sound already in the list moves, and the list stays short. */
export function pushRecent(
  recents: readonly string[],
  path: string,
  max: number = MAX_RECENTS,
): string[] {
  return [path, ...recents.filter((entry) => entry !== path)].slice(0, Math.max(0, max));
}

/** The paths the library still holds. The stored list is left as it is. */
export function existingPaths(
  paths: readonly string[],
  exists: (path: string) => boolean,
): string[] {
  return paths.filter(exists);
}

// ===== Scenes =====

/**
 * An id that no scene uses. It comes from the clock, so the id of a deleted
 * scene is never given again: its command and its key stay its own.
 */
export function newSceneId(scenes: readonly Scene[], stamp: number = Date.now()): string {
  const base = `scene-${Math.max(0, Math.trunc(stamp)).toString(36)}`;
  let id = base;
  let n = 2;
  while (scenes.some((scene) => scene.id === id)) id = `${base}-${n++}`;
  return id;
}

/** Adds a scene made of the given sounds. It may have none yet. */
export function addScene(
  scenes: readonly Scene[],
  name: string,
  paths: readonly string[],
  stamp: number = Date.now(),
): Scene[] {
  const cleaned = cleanPathList([...paths]);
  const id = newSceneId(scenes, stamp);
  const fallback = tr('scenes.defaultName', { n: scenes.length + 1 });
  return [...scenes, { id, name: cleanSceneName(name, fallback), paths: cleaned }];
}

export function renameScene(scenes: readonly Scene[], id: string, name: string): Scene[] {
  return scenes.map((scene) =>
    scene.id === id ? { ...scene, name: cleanSceneName(name, scene.name) } : scene,
  );
}

export function removeScene(scenes: readonly Scene[], id: string): Scene[] {
  return scenes.filter((scene) => scene.id !== id);
}

export function sceneOf(scenes: readonly Scene[], id: string): Scene | undefined {
  return scenes.find((scene) => scene.id === id);
}

// ===== Dock kept between two sessions =====

export function dockPathsOf(entries: readonly { path: string }[]): string[] {
  return cleanPathList(entries.map((entry) => entry.path));
}

/**
 * The paths to save for the dock: its rows, then the saved sounds the library
 * does not hold. A folder that is offline at start must not wipe the dock.
 */
export function mergeDockPaths(
  current: readonly string[],
  stored: readonly string[],
  exists: (path: string) => boolean,
): string[] {
  return cleanPathList([...current, ...stored.filter((path) => !exists(path))]);
}

export interface RestoredSound {
  name: string;
  loop: boolean;
  volume: number;
}

/**
 * Stopped rows for the saved sounds the library still holds. Nothing plays:
 * the user starts a row with its own button.
 */
export function restoreDockEntries(
  paths: readonly string[],
  describe: (path: string) => RestoredSound | undefined,
): DockEntry[] {
  const out: DockEntry[] = [];
  for (const path of paths) {
    const sound = describe(path);
    if (!sound || out.some((entry) => entry.path === path)) continue;
    out.push({
      path,
      name: sound.name,
      state: 'stopped',
      loop: sound.loop,
      volume: Math.min(1, Math.max(0, Number.isFinite(sound.volume) ? sound.volume : 1)),
      instances: 0,
    });
  }
  return out;
}

// ===== Renamed files and folders =====

function movedPath(path: string, oldPath: string, newPath: string, isFolder: boolean): string {
  if (path === oldPath) return newPath;
  if (isFolder && path.startsWith(`${oldPath}/`)) return newPath + path.slice(oldPath.length);
  return path;
}

function movedList(list: readonly string[], oldPath: string, newPath: string, isFolder: boolean) {
  return cleanPathList(list.map((path) => movedPath(path, oldPath, newPath, isFolder)));
}

/** Follows a renamed file or folder in every list. `changed` is false when nothing moved. */
export function renameInCollections(
  collections: Collections,
  oldPath: string,
  newPath: string,
  isFolder: boolean,
): { collections: Collections; changed: boolean } {
  if (oldPath === newPath) return { collections, changed: false };
  const move = (list: readonly string[]) => movedList(list, oldPath, newPath, isFolder);
  const next: Collections = {
    favorites: move(collections.favorites),
    recents: move(collections.recents),
    scenes: collections.scenes.map((scene) => ({ ...scene, paths: move(scene.paths) })),
    dockPaths: move(collections.dockPaths),
  };
  const changed = JSON.stringify(next) !== JSON.stringify(collections);
  return { collections: changed ? next : collections, changed };
}
