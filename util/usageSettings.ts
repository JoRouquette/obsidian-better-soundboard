/**
 * Rules of the Usage settings tab: what makes a tag or band name acceptable, and how many sounds
 * a deletion would touch. Pure functions: no DOM, no plugin, so each rule can be unit tested.
 */

import { DEFAULT_BAND_NAMES, clamp01, type UserBand } from "./bands";
import { MAX_NAME_LENGTH, TAG_TYPES, type SoundTag } from "./soundTags";

export type NameCheck =
  { ok: true; name: string } | { ok: false; message: string };

/** The parts of a sound entry that tags and bands are counted from. */
export interface UsagePref {
  tags?: readonly string[];
  overwrite?: string;
}

function checkLength(raw: string): NameCheck | null {
  const name = raw.trim();
  if (name === "") return { ok: false, message: "Type a name." };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      message: `A name has ${MAX_NAME_LENGTH} characters at most.`,
    };
  }
  return null;
}

/** A tag name: not empty, not too long, not used by another tag (the case does not count). */
export function validateTagName(
  tags: readonly SoundTag[],
  raw: string,
  exceptId?: string,
): NameCheck {
  const refused = checkLength(raw);
  if (refused) return refused;
  const name = raw.trim();
  const lower = name.toLowerCase();
  const clash = tags.find(
    (tag) => tag.id !== exceptId && tag.name.toLowerCase() === lower,
  );
  if (clash) {
    return {
      ok: false,
      message: `A tag named “${clash.name}” already exists.`,
    };
  }
  return { ok: true, name };
}

/** A band name: like a tag name, and never the name of a default band. */
export function validateBandName(
  bands: readonly UserBand[],
  raw: string,
  exceptId?: string,
): NameCheck {
  const refused = checkLength(raw);
  if (refused) return refused;
  const name = raw.trim();
  const lower = name.toLowerCase();
  const reserved = TAG_TYPES.find(
    (type) => DEFAULT_BAND_NAMES[type].toLowerCase() === lower,
  );
  if (reserved !== undefined) {
    return {
      ok: false,
      message: `“${DEFAULT_BAND_NAMES[reserved]}” is the name of a default band.`,
    };
  }
  const clash = bands.find(
    (band) => band.id !== exceptId && band.name.toLowerCase() === lower,
  );
  if (clash) {
    return {
      ok: false,
      message: `A band named “${clash.name}” already exists.`,
    };
  }
  return { ok: true, name };
}

/** How many sounds carry the tag. */
export function tagUsageCount(
  prefs: Readonly<Record<string, UsagePref>>,
  tagId: string,
): number {
  let count = 0;
  for (const pref of Object.values(prefs)) {
    if (pref.tags?.includes(tagId)) count++;
  }
  return count;
}

/** How many sounds play with this band instead of their default band. */
export function bandUsageCount(
  prefs: Readonly<Record<string, UsagePref>>,
  bandId: string,
): number {
  let count = 0;
  for (const pref of Object.values(prefs)) {
    if (pref.overwrite === bandId) count++;
  }
  return count;
}

function soundsPhrase(count: number): string {
  return count === 1 ? "1 sound" : `${count} sounds`;
}

/** The question before a deletion: what goes, and what stays. */
export function deleteQuestion(
  kind: "tag" | "band",
  name: string,
  count: number,
): string {
  if (kind === "tag") {
    return count === 0
      ? `Delete the tag “${name}”? No sound uses it.`
      : `Delete the tag “${name}”? ${soundsPhrase(count)} lose${count === 1 ? "s" : ""} it. The sounds stay in your library.`;
  }
  return count === 0
    ? `Delete the band “${name}”? No sound uses it.`
    : `Delete the band “${name}”? ${soundsPhrase(count)} go${count === 1 ? "es" : ""} back to ${count === 1 ? "its" : "their"} default band.`;
}

/** The volume of a band as a whole percentage, for the label of its slider. */
export function volumePercent(volume: number): number {
  return Math.round(clamp01(volume, 0) * 100);
}
