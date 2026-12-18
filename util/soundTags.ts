/**
 * Tags of the sounds. A sound carries several tags; the first one is its
 * main tag and decides its behaviour (volume, ambience replacement, overlap).
 * A sound without a known tag behaves as an effect. Pure functions: no DOM,
 * no engine, so each rule can be unit tested.
 */

export type TagType = "ambience" | "music" | "effect";

export const TAG_TYPES: readonly TagType[] = ["ambience", "music", "effect"];

/** Behaviour of a sound that has no tag. */
export const UNTAGGED_TYPE: TagType = "effect";

export interface SoundTag {
  id: string;
  name: string;
  type: TagType;
  /** Linear volume between 0 and 1, applied to every sound whose main tag this is. */
  volume: number;
}

const MAX_NAME_LENGTH = 60;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function clamp01(value: number, fallback = 1): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function isTagType(value: unknown): value is TagType {
  return typeof value === "string" && (TAG_TYPES as readonly string[]).includes(value);
}

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, MAX_NAME_LENGTH) : "";
}

function nameTaken(tags: readonly SoundTag[], name: string, exceptId?: string): boolean {
  const lower = name.toLowerCase();
  return tags.some((tag) => tag.id !== exceptId && tag.name.toLowerCase() === lower);
}

/** Reads the saved tag definitions: invalid items are dropped, bad fields fall back. */
export function sanitizeTags(raw: unknown): SoundTag[] {
  if (!Array.isArray(raw)) return [];
  const out: SoundTag[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = cleanName(item.name);
    if (!id || !name || ids.has(id) || nameTaken(out, name)) continue;
    ids.add(id);
    out.push({
      id,
      name,
      type: isTagType(item.type) ? item.type : UNTAGGED_TYPE,
      volume: typeof item.volume === "number" ? clamp01(item.volume) : 1,
    });
  }
  return out;
}

export function newTagId(tags: readonly SoundTag[]): string {
  const used = new Set(tags.map((tag) => tag.id));
  let n = tags.length + 1;
  while (used.has(`tag-${n}`)) n++;
  return `tag-${n}`;
}

/** Adds a tag. An empty or already used name leaves the list as it is. */
export function addTag(
  tags: readonly SoundTag[],
  name: string,
  type: TagType = UNTAGGED_TYPE,
): SoundTag[] {
  const clean = cleanName(name);
  if (!clean || nameTaken(tags, clean)) return [...tags];
  return [...tags, { id: newTagId(tags), name: clean, type, volume: 1 }];
}

function updateTag(
  tags: readonly SoundTag[],
  id: string,
  change: (tag: SoundTag) => SoundTag,
): SoundTag[] {
  return tags.map((tag) => (tag.id === id ? change(tag) : tag));
}

export function renameTag(tags: readonly SoundTag[], id: string, name: string): SoundTag[] {
  const clean = cleanName(name);
  if (!clean || nameTaken(tags, clean, id)) return [...tags];
  return updateTag(tags, id, (tag) => ({ ...tag, name: clean }));
}

export function setTagType(tags: readonly SoundTag[], id: string, type: TagType): SoundTag[] {
  return updateTag(tags, id, (tag) => ({ ...tag, type }));
}

export function setTagVolume(tags: readonly SoundTag[], id: string, volume: number): SoundTag[] {
  return updateTag(tags, id, (tag) => ({ ...tag, volume: clamp01(volume) }));
}

export function removeTag(tags: readonly SoundTag[], id: string): SoundTag[] {
  return tags.filter((tag) => tag.id !== id);
}
// ===== Tags of one sound =====

/** Keeps the ids of known tags, once each, in their order. */
export function cleanSoundTagIds(ids: unknown, tags: readonly SoundTag[]): string[] {
  if (!Array.isArray(ids)) return [];
  const known = new Set(tags.map((tag) => tag.id));
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id === "string" && known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** The main tag: the first tag of the sound that still exists. */
export function principalTag(
  ids: readonly string[] | undefined,
  tags: readonly SoundTag[],
): SoundTag | undefined {
  for (const id of ids ?? []) {
    const tag = tags.find((candidate) => candidate.id === id);
    if (tag) return tag;
  }
  return undefined;
}

export function categoryOf(ids: readonly string[] | undefined, tags: readonly SoundTag[]): TagType {
  return principalTag(ids, tags)?.type ?? UNTAGGED_TYPE;
}

/** Volume of the tag of a sound: 1 when the sound has no tag. */
export function tagVolumeOf(ids: readonly string[] | undefined, tags: readonly SoundTag[]): number {
  return principalTag(ids, tags)?.volume ?? 1;
}

/** Volume sent to the engine: the volume of the sound times the volume of its main tag. */
export function effectiveVolume(
  rawVolume: number,
  ids: readonly string[] | undefined,
  tags: readonly SoundTag[],
): number {
  return clamp01(rawVolume) * tagVolumeOf(ids, tags);
}

/** Adds the tag at the end, or removes it when the sound already has it. */
export function toggleTagId(ids: readonly string[], tagId: string): string[] {
  return ids.includes(tagId) ? ids.filter((id) => id !== tagId) : [...ids, tagId];
}

/** Moves the tag to the front, which makes it the main tag. */
export function makePrincipalId(ids: readonly string[], tagId: string): string[] {
  return [tagId, ...ids.filter((id) => id !== tagId)];
}

/**
 * Drops from every sound the tags that do not exist (a deleted tag, an old
 * file). A sound left without tags loses the field.
 */
export function keepKnownTags<T extends { tags?: string[] }>(
  prefs: Record<string, T>,
  tags: readonly SoundTag[],
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, pref] of Object.entries(prefs)) {
    if (pref.tags === undefined) {
      out[key] = pref;
      continue;
    }
    const { tags: oldTags, ...rest } = pref;
    const kept = cleanSoundTagIds(oldTags, tags);
    out[key] = (kept.length > 0 ? { ...rest, tags: kept } : rest) as T;
  }
  return out;
}

// ===== Ambience replacement =====

export interface DockLike {
  path: string;
  state: string;
}

/**
 * The ambiences to stop when `startedPath` starts: the other ambiences that
 * play or are paused. Nothing is replaced when the started sound is not an
 * ambience: music and effects are never touched.
 */
export function ambiencesToReplace(
  dock: readonly DockLike[],
  startedPath: string,
  categoryOfPath: (path: string) => TagType,
): string[] {
  if (categoryOfPath(startedPath) !== "ambience") return [];
  return dock
    .filter(
      (entry) =>
        entry.path !== startedPath &&
        (entry.state === "playing" || entry.state === "paused") &&
        categoryOfPath(entry.path) === "ambience",
    )
    .map((entry) => entry.path);
}

/**
 * The ambiences to stop when a scene starts: the ambiences that play or are
 * paused and are not part of the scene. A scene without an ambience leaves
 * the running ambiences alone, like a music or an effect does. The ambiences
 * of the scene never replace each other.
 */
export function ambiencesToLeave(
  running: readonly DockLike[],
  scenePaths: readonly string[],
  categoryOfPath: (path: string) => TagType,
): string[] {
  if (!scenePaths.some((path) => categoryOfPath(path) === "ambience")) return [];
  return running
    .filter(
      (entry) =>
        (entry.state === "playing" || entry.state === "paused") &&
        categoryOfPath(entry.path) === "ambience" &&
        !scenePaths.includes(entry.path),
    )
    .map((entry) => entry.path);
}

/** The names of the tags of a sound, for the search. Unknown ids give nothing. */
export function tagNamesOf(ids: readonly string[] | undefined, tags: readonly SoundTag[]): string {
  return (ids ?? [])
    .map((id) => tags.find((tag) => tag.id === id)?.name)
    .filter((name): name is string => name !== undefined)
    .join(" ");
}
