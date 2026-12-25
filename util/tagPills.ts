import { tr, trn } from "../i18n";
import type { SoundTag } from "./soundTags";

/** How many tag pills a row of the library tree draws before it counts the others. */
export const MAX_ROW_PILLS = 2;

export interface RowTagPills {
  /** The names to draw as pills, in the order the user gave the tags. */
  shown: string[];
  /** How many more tags the sound carries. */
  hidden: number;
  /** Every name, for the tooltip of the counter. */
  all: string[];
}

/**
 * The tags of a sound as a row of the tree draws them. A tag that no longer exists, a tag given
 * twice and a tag whose name is empty or only spaces are left out. At most `max` names are shown;
 * the others are counted. A `max` that is not finite (Infinity, NaN) falls back to the default,
 * MAX_ROW_PILLS; a negative one or a fraction is brought to a whole number of at least 0.
 */
export function rowTagPills(
  tags: readonly SoundTag[],
  ids: readonly string[],
  max: number = MAX_ROW_PILLS,
): RowTagPills {
  const names = new Map(tags.map((tag) => [tag.id, tag.name]));
  const seen = new Set<string>();
  const all: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const name = names.get(id);
    if (name !== undefined && name.trim() !== "") all.push(name);
  }
  const limit = Number.isFinite(max)
    ? Math.max(0, Math.floor(max))
    : MAX_ROW_PILLS;
  const shown = all.slice(0, limit);
  return { shown, hidden: all.length - shown.length, all };
}

/** Names in one line. A semicolon separates them: a tag name may hold a comma. */
export function joinTagNames(names: readonly string[]): string {
  return names.join("; ");
}

/** The label of the counter that stands for the pills that a row does not draw. */
export function moreLabel(hidden: number): string {
  return `+${hidden}`;
}

/** What a screen reader says about the tags of a row; empty when there is none. */
export function describeRowTags(names: readonly string[]): string {
  const named = names.filter((name) => name.trim() !== "");
  if (named.length === 0) return "";
  return trn("library.rowTags", named.length, { names: joinTagNames(named) });
}

/**
 * The title of the tag filter: it tells that no tag exists yet, or how many tags narrow the tree.
 * Without a tag in the library, nothing can be selected.
 */
export function tagFilterSummary(active: number, total: number): string {
  const title = tr("library.filterTags");
  if (total <= 0) return tr("library.filterTagsNone", { title });
  return active > 0
    ? trn("library.filterTagsSelected", active, { title })
    : title;
}
