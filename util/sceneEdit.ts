import type { Scene } from "./collections";
import { tr, allTexts } from "../i18n";

/** Most rows the sound picker shows at once, as the tag window of the sidebar does. */
export const MAX_PICKER_ROWS = 100;

/**
 * The scenes with another list of sounds for one scene (same id, same place).
 * Null for an unknown scene or a list without any sound. The same array comes
 * back when nothing changes, so the caller can skip the save.
 */
export function applyScenePaths(
  scenes: readonly Scene[],
  id: string,
  paths: readonly string[],
): readonly Scene[] | null {
  const unique = [...new Set(paths.filter((path) => path !== ""))];
  const scene = scenes.find((entry) => entry.id === id);
  if (!scene || unique.length === 0) return null;
  const same =
    unique.length === scene.paths.length &&
    unique.every((path, i) => path === scene.paths[i]);
  if (same) return scenes;
  return scenes.map((entry) =>
    entry.id === id ? { ...entry, paths: unique } : entry,
  );
}

/** The first "Scene k" free in every language, for a scene the user did not name. */
export function freeSceneName(scenes: readonly Scene[]): string {
  let k = 1;
  const taken = (n: number) => {
    const names = allTexts("scenes.defaultName", { n });
    return scenes.some((scene) => names.includes(scene.name));
  };
  while (taken(k)) k++;
  return tr("scenes.defaultName", { n: k });
}

/** Adds a sound at the end. A sound already in the scene is not added twice. */
export function addPath(paths: readonly string[], path: string): string[] {
  if (path === "" || paths.includes(path)) return [...paths];
  return [...paths, path];
}

/** True when the sound is in the scene and is not its last one: a scene without sound does not exist. */
export function canRemovePath(paths: readonly string[], path: string): boolean {
  return paths.length > 1 && paths.includes(path);
}

/** Takes a sound out. The last sound stays: the user deletes the scene instead. */
export function removePath(paths: readonly string[], path: string): string[] {
  if (!canRemovePath(paths, path)) return [...paths];
  return paths.filter((entry) => entry !== path);
}

/** Moves a sound from one place to another. A place outside the list leaves it as it is. */
export function reorderPath(
  paths: readonly string[],
  from: number,
  to: number,
): string[] {
  const inside = (i: number): boolean =>
    Number.isInteger(i) && i >= 0 && i < paths.length;
  const next = [...paths];
  if (!inside(from) || !inside(to) || from === to) return next;
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(to, 0, moved);
  return next;
}

/** Moves a sound by `delta` places. At either end of the list nothing moves. */
export function movePath(
  paths: readonly string[],
  path: string,
  delta: number,
): string[] {
  const index = paths.indexOf(path);
  if (index < 0) return [...paths];
  return reorderPath(paths, index, index + delta);
}

/**
 * Puts another sound where `oldPath` was. When the scene already holds the new
 * sound, the old one only goes away: a sound is never twice in a scene.
 */
export function replacePath(
  paths: readonly string[],
  oldPath: string,
  newPath: string,
): string[] {
  const index = paths.indexOf(oldPath);
  if (index < 0 || newPath === "" || newPath === oldPath) return [...paths];
  if (paths.includes(newPath))
    return paths.filter((entry) => entry !== oldPath);
  const next = [...paths];
  next[index] = newPath;
  return next;
}

/** The name of a sound as the page shows it: the file name without its extension. */
export function soundName(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const dot = file.lastIndexOf(".");
  return dot > 0 ? file.slice(0, dot) : file;
}

/** The folder of a sound, or an empty text for a sound at the root. */
export function soundFolder(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

export interface SceneRow {
  path: string;
  name: string;
  /** Where the sound lives, to tell two sounds of the same name apart. */
  folder: string;
  /** The library no longer lists the file. The scene keeps its path. */
  missing: boolean;
}

/**
 * The rows of a scene, in start order. Without a loaded library nothing is
 * called missing: the list would otherwise show every sound as lost.
 */
export function sceneRows(
  scene: Scene,
  exists: (path: string) => boolean,
  libraryReady: boolean,
): SceneRow[] {
  return scene.paths.map((path) => ({
    path,
    name: soundName(path),
    folder: soundFolder(path),
    missing: libraryReady && !exists(path),
  }));
}

export type ScenePanelState =
  | { kind: "none" }
  | {
      kind: "scene";
      scene: Scene;
      /** The scene that was open is gone: the panel shows the first one and says so. */
      fellBack: boolean;
      libraryReady: boolean;
    };

/** What the Scene panel shows for the scenes in the data and the scene chosen before. */
export function scenePanelState(
  scenes: readonly Scene[],
  selectedId: string | undefined,
  libraryReady: boolean,
): ScenePanelState {
  const first = scenes[0];
  if (!first) return { kind: "none" };
  const chosen = scenes.find((scene) => scene.id === selectedId);
  return {
    kind: "scene",
    scene: chosen ?? first,
    fellBack: selectedId !== undefined && chosen === undefined,
    libraryReady,
  };
}

/** The sentence a screen reader hears after a move. `index` starts at 0. */
export function moveAnnouncement(
  name: string,
  index: number,
  total: number,
): string {
  return tr("scenes.moved", { name, position: index + 1, total });
}

export interface PickerSound {
  path: string;
}

/**
 * The sounds the picker lists: those that match every word of the search (in
 * the name or the folder) and that the scene does not hold yet, at most `max`.
 */
export function pickerSounds<T extends PickerSound>(
  files: readonly T[],
  query: string,
  exclude: readonly string[],
  max: number = MAX_PICKER_ROWS,
): { items: T[]; total: number } {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  const matching = files
    .filter((file) => !exclude.includes(file.path))
    .filter((file) => {
      const text =
        `${soundName(file.path)} ${soundFolder(file.path)}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort(
      (a, b) =>
        soundName(a.path).localeCompare(soundName(b.path), "en") ||
        a.path.localeCompare(b.path, "en"),
    );
  return { items: matching.slice(0, Math.max(0, max)), total: matching.length };
}
