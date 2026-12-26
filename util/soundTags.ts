/**
 * Tags and behaviour types of the sounds. A sound carries sort tags (a name, no volume) and one or
 * two bands that decide how it behaves and how loud it is (see bands.ts). A sound without a band
 * behaves as an effect. Pure functions: no DOM, no engine, so each rule can be unit tested.
 */

export type TagType = "ambience" | "music" | "effect";

export const TAG_TYPES: readonly TagType[] = ["ambience", "music", "effect"];

/** Behaviour of a sound that has no band. */
export const UNTAGGED_TYPE: TagType = "effect";

/** A sort tag: it finds sounds, it never changes how they play. */
export interface SoundTag {
  id: string;
  name: string;
  /** The tag this one is under; a tag without it is at the top level. */
  parentId?: string;
  /** The default list that created the tag. */
  list?: string;
}

/** Levels of the tag tree, the top one included. */
export const MAX_TAG_DEPTH = 3;

export const MAX_NAME_LENGTH = 60;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isTagType(value: unknown): value is TagType {
  return (
    typeof value === "string" &&
    (TAG_TYPES as readonly string[]).includes(value)
  );
}

export function cleanName(value: unknown): string {
  return typeof value === "string"
    ? value.trim().slice(0, MAX_NAME_LENGTH)
    : "";
}

function nameTaken(
  tags: readonly SoundTag[],
  name: string,
  exceptId?: string,
): boolean {
  const lower = name.toLowerCase();
  return tags.some(
    (tag) => tag.id !== exceptId && tag.name.toLowerCase() === lower,
  );
}

/** Reads the saved tag definitions: invalid items are dropped; a type or volume of an old file is ignored. */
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
    const parentId =
      typeof item.parentId === "string" ? item.parentId.trim() : "";
    const tag: SoundTag = { id, name };
    if (parentId) tag.parentId = parentId;
    if (typeof item.list === "string" && item.list) tag.list = item.list;
    out.push(tag);
  }
  return repairTree(out);
}

/**
 * Sends back to the top a tag whose parent does not exist, is itself, closes a
 * loop or would put it below the last level.
 */
function repairTree(tags: SoundTag[]): SoundTag[] {
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  for (const tag of tags) {
    let depth = 1;
    let current = tag;
    const seen = new Set<string>([tag.id]);
    while (current.parentId !== undefined) {
      const parent = byId.get(current.parentId);
      if (!parent || seen.has(parent.id) || depth >= MAX_TAG_DEPTH) {
        delete tag.parentId;
        break;
      }
      seen.add(parent.id);
      current = parent;
      depth++;
    }
  }
  return tags;
}

// ===== The tree =====

/** The tag and the tags above it, from the top one down. */
export function tagLineage(tags: readonly SoundTag[], id: string): SoundTag[] {
  const byId = new Map(tags.map((tag) => [tag.id, tag]));
  const out: SoundTag[] = [];
  let tag = byId.get(id);
  while (tag && !out.includes(tag)) {
    out.unshift(tag);
    tag = tag.parentId === undefined ? undefined : byId.get(tag.parentId);
  }
  return out;
}

/** The names from the top level down to the tag. */
export function tagPath(tags: readonly SoundTag[], id: string): string {
  return tagLineage(tags, id)
    .map((tag) => tag.name)
    .join(" › ");
}

/** The tags in the order the tree shows them, each with its level (0 at the top). */
export function orderTags(
  tags: readonly SoundTag[],
): { tag: SoundTag; depth: number }[] {
  const ids = new Set(tags.map((tag) => tag.id));
  const out: { tag: SoundTag; depth: number }[] = [];
  const visit = (parentId: string | undefined, depth: number): void => {
    for (const tag of tags) {
      const parent =
        tag.parentId !== undefined && ids.has(tag.parentId)
          ? tag.parentId
          : undefined;
      if (parent !== parentId) continue;
      out.push({ tag, depth });
      visit(tag.id, depth + 1);
    }
  };
  visit(undefined, 0);
  return out;
}

/** The given ids and the ids of every tag above them: a sound under a tag counts for its parents. */
export function withAncestorIds(
  tags: readonly SoundTag[],
  ids: readonly string[],
): string[] {
  const out = new Set<string>();
  for (const id of ids) for (const tag of tagLineage(tags, id)) out.add(tag.id);
  return [...out];
}

/** Levels of the branch that starts at the tag: 1 without a child. */
function branchHeight(tags: readonly SoundTag[], id: string): number {
  const below = tags
    .filter((tag) => tag.parentId === id)
    .map((tag) => branchHeight(tags, tag.id));
  return 1 + Math.max(0, ...below);
}

/**
 * The tags that can receive the tag as a child, in tree order. Without an id,
 * those that can receive a new tag.
 */
export function parentChoices(
  tags: readonly SoundTag[],
  id?: string,
): SoundTag[] {
  const height = id === undefined ? 1 : branchHeight(tags, id);
  // The tree order gives the lineage of each candidate without reading it again.
  const lineage: string[] = [];
  return orderTags(tags)
    .filter(({ tag, depth }) => {
      lineage.length = depth;
      lineage.push(tag.id);
      return (
        !(id !== undefined && lineage.includes(id)) &&
        lineage.length + height <= MAX_TAG_DEPTH
      );
    })
    .map((entry) => entry.tag);
}

// ===== Folding =====

export interface TagRow {
  tag: SoundTag;
  depth: number;
  hasChildren: boolean;
  open: boolean;
}

/**
 * The rows a folded tree shows. A branch is closed unless the user opened it or
 * it holds a checked tag; the choice of the user wins.
 */
export function foldTags(
  tags: readonly SoundTag[],
  chosen: ReadonlyMap<string, boolean>,
  checked: readonly string[] = [],
): TagRow[] {
  const holding = new Set<string>();
  for (const id of checked)
    for (const tag of tagLineage(tags, id).slice(0, -1)) holding.add(tag.id);
  const parents = new Set(tags.map((tag) => tag.parentId));
  const out: TagRow[] = [];
  let hiddenBelow = Infinity;
  for (const { tag, depth } of orderTags(tags)) {
    if (depth > hiddenBelow) continue;
    const hasChildren = parents.has(tag.id);
    const open = hasChildren && (chosen.get(tag.id) ?? holding.has(tag.id));
    hiddenBelow = hasChildren && !open ? depth : Infinity;
    out.push({ tag, depth, hasChildren, open });
  }
  return out;
}

/** Opens the tag and every branch above it. */
export function unfoldTo(
  tags: readonly SoundTag[],
  chosen: Map<string, boolean>,
  id: string | undefined,
): void {
  if (id === undefined) return;
  for (const tag of tagLineage(tags, id)) chosen.set(tag.id, true);
}

/** Puts the tag under another one, or at the top. A move the tree refuses changes nothing. */
export function moveTag(
  tags: readonly SoundTag[],
  id: string,
  parentId: string | undefined,
): SoundTag[] {
  if (
    parentId !== undefined &&
    !parentChoices(tags, id).some((tag) => tag.id === parentId)
  )
    return [...tags];
  return tags.map((tag) => {
    if (tag.id !== id) return tag;
    return under(tag, parentId);
  });
}

/** The tag under another parent, or at the top, with everything else it carries. */
function under(tag: SoundTag, parentId: string | undefined): SoundTag {
  const moved: SoundTag = { ...tag };
  if (parentId === undefined) delete moved.parentId;
  else moved.parentId = parentId;
  return moved;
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
  parentId?: string,
): SoundTag[] {
  const clean = cleanName(name);
  if (!clean || nameTaken(tags, clean)) return [...tags];
  const tag = { id: newTagId(tags), name: clean };
  if (parentId === undefined) return [...tags, tag];
  if (!parentChoices(tags).some((choice) => choice.id === parentId))
    return [...tags];
  return [...tags, { ...tag, parentId }];
}

export function renameTag(
  tags: readonly SoundTag[],
  id: string,
  name: string,
): SoundTag[] {
  const clean = cleanName(name);
  if (!clean || nameTaken(tags, clean, id)) return [...tags];
  return tags.map((tag) => (tag.id === id ? { ...tag, name: clean } : tag));
}

export function removeTag(tags: readonly SoundTag[], id: string): SoundTag[] {
  const parentId = tags.find((tag) => tag.id === id)?.parentId;
  return tags
    .filter((tag) => tag.id !== id)
    .map((tag) => {
      return tag.parentId === id ? under(tag, parentId) : tag;
    });
}

// ===== Tags of one sound =====

/** Keeps the ids of known tags, once each, in their order. */
export function cleanSoundTagIds(
  ids: unknown,
  tags: readonly SoundTag[],
): string[] {
  if (!Array.isArray(ids)) return [];
  const known = new Set(tags.map((tag) => tag.id));
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id === "string" && known.has(id) && !out.includes(id))
      out.push(id);
  }
  return out;
}

/** Adds the tag at the end, or removes it when the sound already has it. */
export function toggleTagId(ids: readonly string[], tagId: string): string[] {
  return ids.includes(tagId)
    ? ids.filter((id) => id !== tagId)
    : [...ids, tagId];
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
  if (!scenePaths.some((path) => categoryOfPath(path) === "ambience"))
    return [];
  return running
    .filter(
      (entry) =>
        (entry.state === "playing" || entry.state === "paused") &&
        categoryOfPath(entry.path) === "ambience" &&
        !scenePaths.includes(entry.path),
    )
    .map((entry) => entry.path);
}

/** The names of the tags of a sound and of their parents, for the search. Unknown ids give nothing. */
export function tagNamesOf(
  ids: readonly string[] | undefined,
  tags: readonly SoundTag[],
): string {
  return withAncestorIds(tags, ids ?? [])
    .map((id) => tags.find((tag) => tag.id === id)?.name)
    .filter((name): name is string => name !== undefined)
    .join(" ");
}
