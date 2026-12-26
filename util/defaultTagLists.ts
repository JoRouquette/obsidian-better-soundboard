/** Turning a default tag list on or off. Pure functions. */

import { DEFAULT_TAG_LISTS } from "../i18n/defaultTagLists";
import {
  addTag,
  parentChoices,
  removeTag,
  tagLineage,
  type SoundTag,
} from "./soundTags";

/** The name of a `French|English` entry in the given language. */
export function listName(entry: string, locale: "en" | "fr"): string {
  const [fr, en] = entry.split("|") as [string, string];
  return locale === "fr" ? fr : en;
}

/** A tag that already carries the name, in either language. */
function findNamed(
  tags: readonly SoundTag[],
  entry: string,
): SoundTag | undefined {
  const names = entry.split("|").map((name) => name.toLowerCase());
  return tags.find((tag) => names.includes(tag.name.toLowerCase()));
}

/**
 * Creates the missing tags of the list. A tag that exists stays where it is;
 * its sub-tags go under it, or higher when the tree has no level left there.
 */
export function addDefaultList(
  tags: readonly SoundTag[],
  listId: string,
  locale: "en" | "fr",
): SoundTag[] {
  const list = DEFAULT_TAG_LISTS.find((candidate) => candidate.id === listId);
  if (!list) return [...tags];
  let out = [...tags];

  const ensure = (entry: string, wanted: SoundTag | undefined): SoundTag => {
    const existing = findNamed(out, entry);
    if (existing) return existing;
    const open = new Set(parentChoices(out).map((tag) => tag.id));
    const parent = wanted
      ? tagLineage(out, wanted.id)
          .reverse()
          .find((tag) => open.has(tag.id))
      : undefined;
    const next = addTag(out, listName(entry, locale), parent?.id);
    const created: SoundTag = { ...next[next.length - 1], list: listId };
    out = [...next.slice(0, -1), created];
    return created;
  };

  const root = ensure(list.name, undefined);
  for (const category of list.categories) {
    const branch = ensure(category.name, root);
    for (const entry of category.tags) ensure(entry, branch);
  }
  return out;
}

/** The tags after a list is turned on or off; a tag any sound carries is kept. */
export function switchDefaultList(
  tags: readonly SoundTag[],
  listId: string,
  on: boolean,
  locale: "en" | "fr",
  soundPrefs: Record<string, { tags?: string[] } | undefined>,
): SoundTag[] {
  if (on) return addDefaultList(tags, listId, locale);
  const used = new Set(
    Object.values(soundPrefs).flatMap((pref) => pref?.tags ?? []),
  );
  return removeDefaultList(tags, listId, used);
}

/** Removes the tags the list created that no sound carries and that hold no tag to keep. */
export function removeDefaultList(
  tags: readonly SoundTag[],
  listId: string,
  used: ReadonlySet<string>,
): SoundTag[] {
  let out = [...tags];
  for (;;) {
    const parents = new Set(out.map((tag) => tag.parentId));
    const gone = out.find(
      (tag) => tag.list === listId && !used.has(tag.id) && !parents.has(tag.id),
    );
    if (!gone) return out;
    out = removeTag(out, gone.id);
  }
}
