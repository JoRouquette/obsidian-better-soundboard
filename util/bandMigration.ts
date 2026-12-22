/**
 * Migration of the tags of schema 2 to the bands of schema 3. Pure module (no Obsidian API).
 *
 * Before, the first tag of a sound (its main tag) gave it a behaviour (the type of the tag) and a
 * volume (the volume of the tag, applied on top of the volume of the sound). Now the type becomes
 * the default band of the sound and the volume of the tag moves into the volume of the sound, so
 * that each sound behaves and sounds as it did. The tags stay as sort tags, in the same order.
 */

import { clamp01 } from "./bands";
import { UNTAGGED_TYPE, isTagType, type TagType } from "./soundTags";

/** A tag as schema 2 saved it: only what the migration reads. */
export interface LegacyTag {
  id: string;
  type: TagType;
  volume: number;
}

/** Reads the tags of a schema 2 file; items without an id are dropped. */
export function readLegacyTags(raw: unknown): LegacyTag[] {
  if (!Array.isArray(raw)) return [];
  const out: LegacyTag[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const entry = item as Record<string, unknown>;
    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    if (!id || out.some((tag) => tag.id === id)) continue;
    out.push({
      id,
      type: isTagType(entry.type) ? entry.type : UNTAGGED_TYPE,
      volume: typeof entry.volume === "number" ? clamp01(entry.volume) : 1,
    });
  }
  return out;
}

interface MigratablePref {
  volume?: number;
  tags?: string[];
  band?: TagType;
}

/**
 * Gives each sound the band of its main tag and folds the volume of that tag into its own volume.
 * A sound without a known tag is left as it is (an effect at its own volume), and so is a sound that
 * already has a band. The volume field is dropped when the result is 1, the default.
 */
export function migratePrefsToBands<P extends MigratablePref>(
  prefs: Record<string, P>,
  legacyTags: readonly LegacyTag[],
): Record<string, P> {
  const out: Record<string, P> = {};
  for (const [key, pref] of Object.entries(prefs)) {
    const main =
      pref.band === undefined ? firstKnown(pref.tags, legacyTags) : undefined;
    if (!main) {
      out[key] = pref;
      continue;
    }
    const { volume, ...rest } = pref;
    const next: MigratablePref = { ...rest };
    if (main.type !== UNTAGGED_TYPE) next.band = main.type;
    const folded = clamp01(volume ?? 1) * main.volume;
    if (folded !== 1) next.volume = folded;
    out[key] = next as P;
  }
  return out;
}

function firstKnown(
  ids: readonly string[] | undefined,
  tags: readonly LegacyTag[],
): LegacyTag | undefined {
  for (const id of ids ?? []) {
    const tag = tags.find((candidate) => candidate.id === id);
    if (tag) return tag;
  }
  return undefined;
}
