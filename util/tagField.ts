/**
 * Rules of the tag field of the sound details: add a tag to a sound (creating it when it does not
 * exist), suggest the tags that fit what is typed, remove one. Pure functions: no DOM, no plugin.
 */

import { tr, trn } from "../i18n";
import { newTagId, type SoundTag } from "./soundTags";
import { validateTagName } from "./usageSettings";

/** The most suggestions the list shows. */
export const MAX_SUGGESTIONS = 8;

export type AddTagSuccess = {
  ok: true;
  /** The tag definitions after the call (a new tag at the end, or the same list). */
  tags: SoundTag[];
  /** The ids of the sound after the call. */
  tagIds: string[];
  /** The tag that was added to the sound. */
  tagId: string;
  /** True when the tag did not exist and was created. */
  created: boolean;
};

export type AddTagResult = AddTagSuccess | { ok: false; error: string };

/**
 * The tag that has this name: the case does not count, the accents do (the same rule as the Usage
 * tab). The name is trimmed first. An empty name has no tag.
 */
export function findTagByName(
  tags: readonly SoundTag[],
  raw: string,
): SoundTag | undefined {
  const lower = raw.trim().toLowerCase();
  return tags.find((tag) => tag.name.toLowerCase() === lower);
}

/**
 * Gives a tag to a sound by its typed name. A name that matches a tag (the case does not count)
 * gives that tag and creates nothing; any other name that is valid creates the tag, with an id
 * that is never reused, and gives it. A tag the sound has already is not added twice.
 */
export function addTagAndAssign(
  tags: readonly SoundTag[],
  assignedIds: readonly string[],
  raw: string,
): AddTagResult {
  const existing = findTagByName(tags, raw);
  if (existing) {
    return {
      ok: true,
      tags: [...tags],
      tagIds: assignedIds.includes(existing.id)
        ? [...assignedIds]
        : [...assignedIds, existing.id],
      tagId: existing.id,
      created: false,
    };
  }
  const check = validateTagName(tags, raw);
  if (!check.ok) return { ok: false, error: check.message };
  const tag: SoundTag = { id: newTagId(tags), name: check.name };
  return {
    ok: true,
    tags: [...tags, tag],
    tagIds: [...assignedIds, tag.id],
    tagId: tag.id,
    created: true,
  };
}

/** Removes a tag from the ids of a sound. An id the sound does not have changes nothing. */
export function removeTagId(ids: readonly string[], tagId: string): string[] {
  return ids.filter((id) => id !== tagId);
}

/** Lower case and no accent, to compare what is typed with a name. */
export function foldForSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * The tags the sound does not have yet whose name holds what is typed (the case and the accents
 * do not count). The name that is exactly what is typed comes first, then the names that start
 * with it, then the others; each group keeps the order of the list. An empty input gives every
 * tag the sound lacks. The tags the sound has are dropped before the cut to MAX_SUGGESTIONS.
 */
export function suggestTags(
  tags: readonly SoundTag[],
  assignedIds: readonly string[],
  query: string,
): SoundTag[] {
  const needle = foldForSearch(query.trim());
  const exact: SoundTag[] = [];
  const starts: SoundTag[] = [];
  const holds: SoundTag[] = [];
  for (const tag of tags) {
    if (assignedIds.includes(tag.id)) continue;
    const name = foldForSearch(tag.name);
    if (needle !== "" && name === needle) exact.push(tag);
    else if (name.startsWith(needle)) starts.push(tag);
    else if (name.includes(needle)) holds.push(tag);
  }
  return [...exact, ...starts, ...holds].slice(0, MAX_SUGGESTIONS);
}

/**
 * True when the typed name is not empty and no tag has exactly this name (the case does not
 * count): the list then offers to create it. A name that is too long is still offered: the
 * refusal says why.
 */
export function offersCreation(
  tags: readonly SoundTag[],
  query: string,
): boolean {
  return query.trim() !== "" && findTagByName(tags, query) === undefined;
}

/** A line of the suggestion list: a tag the sound lacks, or the creation of the typed name. */
export type TagOption =
  { kind: "tag"; tag: SoundTag } | { kind: "create"; name: string };

export function optionName(option: TagOption): string {
  return option.kind === "tag" ? option.tag.name : option.name;
}

/** The lines of the list: the tags that fit what is typed, then the creation of the typed name. */
export function buildOptions(
  tags: readonly SoundTag[],
  assignedIds: readonly string[],
  query: string,
): TagOption[] {
  const options: TagOption[] = suggestTags(tags, assignedIds, query).map(
    (tag) => ({ kind: "tag", tag }),
  );
  if (offersCreation(tags, query))
    options.push({ kind: "create", name: query.trim() });
  return options;
}

/** The line that is active when a list opens or changes: the first one, if there is one. */
export function defaultActiveIndex(options: readonly TagOption[]): number {
  return options.length > 0 ? 0 : -1;
}

/**
 * What Enter does. The active line wins. Without an active line, a typed name is added as it is
 * (the list may be closed); an empty field does nothing.
 */
export function pickOnEnter(
  options: readonly TagOption[],
  activeIndex: number,
  query: string,
): { kind: "none" } | { kind: "assign"; name: string } {
  const active = options[activeIndex];
  if (active) return { kind: "assign", name: optionName(active) };
  if (query.trim() === "") return { kind: "none" };
  return { kind: "assign", name: query };
}

/** What the status line says about the list when it opens or changes. */
export function describeSuggestions(count: number): string {
  if (count === 0) return tr("detail.noMatch");
  return trn("detail.suggestions", count);
}

/** The two writes of the plugin that a tag change needs. */
export interface TagWriter {
  setSoundTags(tags: SoundTag[]): void;
  setTagIdsForPath(path: string, ids: readonly string[]): void;
}

/**
 * Writes the result of addTagAndAssign: the tags when one is created, then the tags of the sound
 * when they changed. These are two writes. If one throws, the error is reported and the state of
 * before is put back (the tags, and the tags of the sound when no tag was created), each step on
 * its own so that a failing undo does not stop the other. Returns true when everything is written.
 */
export function applyTagResult(
  writer: TagWriter,
  path: string,
  before: { tags: readonly SoundTag[]; ids: readonly string[] },
  result: AddTagSuccess,
  report: (error: unknown) => void,
): boolean {
  try {
    if (result.created) writer.setSoundTags(result.tags);
    if (result.tagIds.length !== before.ids.length)
      writer.setTagIdsForPath(path, result.tagIds);
    return true;
  } catch (error) {
    report(error);
  }
  try {
    writer.setSoundTags([...before.tags]);
  } catch (error) {
    report(error);
  }
  if (!result.created) {
    try {
      writer.setTagIdsForPath(path, [...before.ids]);
    } catch (error) {
      report(error);
    }
  }
  return false;
}
