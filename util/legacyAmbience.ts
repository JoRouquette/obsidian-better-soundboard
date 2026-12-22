/**
 * Sounds that lived under an "Ambience" folder used to behave as ambiences because
 * of their folder. That rule was replaced by tags, then by bands: this migration puts those
 * sounds in the ambience band once, so their behaviour does not change on update.
 * Pure module (no Obsidian API).
 */

import { clamp01 } from "./bands";
import type { TagType } from "./soundTags";

/** The global ambience volume the settings used to hold; kept in a saved file as an unknown key. */
export function legacyAmbienceVolume(settings: unknown): unknown {
  return typeof settings === "object" && settings !== null
    ? (settings as Record<string, unknown>)["ambienceVolume"]
    : undefined;
}

/** The old folder rule: any folder of the path is named "ambience". */
export function isLegacyAmbiencePath(path: string): boolean {
  return path
    .toLowerCase()
    .replace(/\\/g, "/")
    .split("/")
    .slice(0, -1)
    .includes("ambience");
}

interface BandedPref {
  tags?: string[];
  band?: TagType;
  volume?: number;
}

export interface AmbienceMigration<P extends BandedPref> {
  prefs: Record<string, P>;
  /** Sounds that moved to the ambience band. */
  moved: number;
}

/**
 * Puts the sounds under an "Ambience" folder that carry no tag and no band in the ambience band.
 * Their volume becomes their own volume times the old global ambience volume, so they sound as
 * they did. A sound that already has a tag or a band is left as it is.
 */
export function migrateAmbienceFolders<P extends BandedPref>(input: {
  prefs: Record<string, P>;
  paths: readonly string[];
  keyOf: (path: string) => string;
  volume: unknown;
}): AmbienceMigration<P> {
  const { prefs, paths, keyOf } = input;
  const global = typeof input.volume === "number" ? clamp01(input.volume) : 1;
  const outPrefs: Record<string, P> = { ...prefs };
  let moved = 0;
  for (const path of paths) {
    if (!isLegacyAmbiencePath(path)) continue;
    const key = keyOf(path);
    const pref = outPrefs[key];
    if ((pref?.tags ?? []).length > 0 || pref?.band !== undefined) continue;
    const next: BandedPref = { ...(pref ?? {}), band: "ambience" };
    const volume = clamp01(pref?.volume ?? 1) * global;
    if (volume !== 1) next.volume = volume;
    else delete next.volume;
    outPrefs[key] = next as P;
    moved++;
  }
  return { prefs: outPrefs, moved };
}
