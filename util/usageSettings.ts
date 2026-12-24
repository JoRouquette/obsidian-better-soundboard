/**
 * Rules of the Usage settings tab: what makes a tag or band name acceptable, and how many sounds
 * a deletion would touch. Pure functions: no DOM, no plugin, so each rule can be unit tested.
 */

import type { UserBand } from "./bands";
import { MAX_NAME_LENGTH, type SoundTag } from "./soundTags";
import { bandName, reservedBandType, tr, trn } from "../i18n";

export type NameCheck =
  { ok: true; name: string } | { ok: false; message: string };

/** The parts of a sound entry that tags and bands are counted from. */
export interface UsagePref {
  tags?: readonly string[];
  overwrite?: string;
}

function checkLength(raw: string): NameCheck | null {
  const name = raw.trim();
  if (name === "") return { ok: false, message: tr("usage.typeName") };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      message: tr("usage.nameTooLong", { max: MAX_NAME_LENGTH }),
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
      message: tr("usage.tagExists", { name: clash.name }),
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
  // A band saved before its name became reserved can keep it.
  const own = bands.find((band) => band.id === exceptId);
  if (own?.name.toLowerCase() === lower) return { ok: true, name };
  const reserved = reservedBandType(lower);
  if (reserved !== undefined) {
    return {
      ok: false,
      message: tr("usage.defaultBandName", { name: bandName(reserved) }),
    };
  }
  const clash = bands.find(
    (band) => band.id !== exceptId && band.name.toLowerCase() === lower,
  );
  if (clash) {
    return {
      ok: false,
      message: tr("usage.bandExists", { name: clash.name }),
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

/** The question before a deletion: what goes, and what stays. */
export function deleteQuestion(
  kind: "tag" | "band",
  name: string,
  count: number,
): string {
  if (kind === "tag") {
    return count === 0
      ? tr("usage.deleteTagUnused", { name })
      : trn("usage.deleteTagUsed", count, { name });
  }
  return count === 0
    ? tr("usage.deleteBandUnused", { name })
    : trn("usage.deleteBandUsed", count, { name });
}
