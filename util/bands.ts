/**
 * Bands: they decide how a sound behaves and how loud it is. Three bands exist for ever (music,
 * ambience, effect: the ids of the code do not change); the user can add more. A sound has the
 * default band it belongs to (an effect when none is set) and may have one overwrite, a band added
 * by the user; the overwrite replaces the default band for the behaviour and the volume.
 * Pure functions: no DOM, no engine.
 */

import {
  TAG_TYPES,
  UNTAGGED_TYPE,
  cleanName,
  isTagType,
  type TagType,
} from "./soundTags";
import { reservedBandType } from "../i18n";

/** Volume of each default band, 0 to 1. */
export type BandVolumes = Record<TagType, number>;

/** A band added by the user: its type decides the behaviour of its sounds. */
export interface UserBand {
  id: string;
  name: string;
  type: TagType;
  volume: number;
}

/** What a sound says about its bands. */
export interface SoundBands {
  band?: TagType;
  overwrite?: string;
}

/** The band that counts for a sound. The id of a default band is its type. */
export interface ActiveBand {
  id: string;
  type: TagType;
  volume: number;
}

export const DEFAULT_BAND_VOLUMES: BandVolumes = {
  music: 1,
  ambience: 1,
  effect: 1,
};

/** Names of the default bands in the interface. */
export const DEFAULT_BAND_NAMES: Record<TagType, string> = {
  music: "Music",
  ambience: "Ambience",
  effect: "Effect",
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function clamp01(value: number, fallback = 1): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function sanitizeBandVolumes(raw: unknown): BandVolumes {
  const source = isRecord(raw) ? raw : {};
  const out: BandVolumes = { ...DEFAULT_BAND_VOLUMES };
  for (const type of TAG_TYPES) {
    const value = source[type];
    if (typeof value === "number") out[type] = clamp01(value);
  }
  return out;
}

function nameTaken(
  bands: readonly UserBand[],
  name: string,
  exceptId?: string,
): boolean {
  const lower = name.toLowerCase();
  const isDefault = TAG_TYPES.some(
    (type) => DEFAULT_BAND_NAMES[type].toLowerCase() === lower,
  );
  return (
    isDefault ||
    bands.some(
      (band) => band.id !== exceptId && band.name.toLowerCase() === lower,
    )
  );
}

/** Reads the saved bands: invalid items, duplicate ids and names (also the names of the default bands) are dropped. */
export function sanitizeUserBands(raw: unknown): UserBand[] {
  if (!Array.isArray(raw)) return [];
  const out: UserBand[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = cleanName(item.name);
    if (
      !id ||
      !name ||
      ids.has(id) ||
      (TAG_TYPES as readonly string[]).includes(id) ||
      nameTaken(out, name)
    ) {
      continue;
    }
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

/** A fresh id: above every number in use, so the id of a deleted band is not given again at once. */
export function newBandId(bands: readonly UserBand[]): string {
  const used = new Set(bands.map((band) => band.id));
  let n = 1;
  for (const band of bands) {
    const match = /^band-(\d+)$/.exec(band.id);
    if (match) n = Math.max(n, Number(match[1]) + 1);
  }
  while (used.has(`band-${n}`)) n++;
  return `band-${n}`;
}

/** Adds a band. An empty name, or a name already used (by a default band too), leaves the list as it is. */
export function addBand(
  bands: readonly UserBand[],
  name: string,
  type: TagType = UNTAGGED_TYPE,
): UserBand[] {
  const clean = cleanName(name);
  if (!clean || reservedBandType(clean) || nameTaken(bands, clean)) return [...bands];
  return [...bands, { id: newBandId(bands), name: clean, type, volume: 1 }];
}

export function renameBand(
  bands: readonly UserBand[],
  id: string,
  name: string,
): UserBand[] {
  const clean = cleanName(name);
  const own = bands.find((band) => band.id === id);
  const keeps = own?.name.toLowerCase() === clean.toLowerCase();
  if (!clean || (!keeps && (reservedBandType(clean) || nameTaken(bands, clean, id))))
    return [...bands];
  return bands.map((band) =>
    band.id === id ? { ...band, name: clean } : band,
  );
}

export function setBandType(
  bands: readonly UserBand[],
  id: string,
  type: TagType,
): UserBand[] {
  return bands.map((band) => (band.id === id ? { ...band, type } : band));
}

export function removeBand(bands: readonly UserBand[], id: string): UserBand[] {
  return bands.filter((band) => band.id !== id);
}

/** Sets the volume of a default band (its type is its id) or of a band added by the user. */
export function setBandVolume(
  volumes: BandVolumes,
  bands: readonly UserBand[],
  id: string,
  volume: number,
): { volumes: BandVolumes; bands: UserBand[] } {
  const clean = clamp01(volume);
  if (isTagType(id))
    return { volumes: { ...volumes, [id]: clean }, bands: [...bands] };
  return {
    volumes: { ...volumes },
    bands: bands.map((band) =>
      band.id === id ? { ...band, volume: clean } : band,
    ),
  };
}

/** The band that counts: the overwrite when it still exists, else the default band of the sound. */
export function activeBand(
  sound: SoundBands | undefined,
  volumes: BandVolumes,
  bands: readonly UserBand[],
): ActiveBand {
  const over = sound?.overwrite
    ? bands.find((band) => band.id === sound.overwrite)
    : undefined;
  if (over) return { id: over.id, type: over.type, volume: over.volume };
  const type = isTagType(sound?.band) ? sound.band : UNTAGGED_TYPE;
  return { id: type, type, volume: volumes[type] };
}

/** The behaviour of the sound: the type of its band. */
export function categoryOf(
  sound: SoundBands | undefined,
  volumes: BandVolumes,
  bands: readonly UserBand[],
): TagType {
  return activeBand(sound, volumes, bands).type;
}

/** Volume sent to the engine: the volume of the sound times the volume of its band. */
export function effectiveVolume(
  rawVolume: number,
  sound: SoundBands | undefined,
  volumes: BandVolumes,
  bands: readonly UserBand[],
): number {
  return clamp01(rawVolume) * activeBand(sound, volumes, bands).volume;
}

/**
 * Drops from every sound an overwrite that points to a band that does not exist (a deleted band):
 * the sound falls back on its default band. A sound left with no field loses its entry.
 */
export function keepKnownBands<T extends { overwrite?: string }>(
  prefs: Record<string, T>,
  bands: readonly UserBand[],
): Record<string, T> {
  const known = new Set(bands.map((band) => band.id));
  const out: Record<string, T> = {};
  for (const [key, pref] of Object.entries(prefs)) {
    if (pref.overwrite === undefined || known.has(pref.overwrite)) {
      out[key] = pref;
      continue;
    }
    const { overwrite: dropped, ...rest } = pref;
    void dropped;
    out[key] = rest as unknown as T;
  }
  return out;
}

/** The id of the band of a sound, for the Mix band and the random pick. */
export function bandIdOf(
  sound: SoundBands | undefined,
  volumes: BandVolumes,
  bands: readonly UserBand[],
): string {
  return activeBand(sound, volumes, bands).id;
}

/**
 * The sounds that belong to a band: the scope of its slider and of its dice.
 * A path with no band to read (the track a playlist is playing, which follows the volume of its
 * playlist) has `null` and never matches, so a slider never moves a volume the sound does not carry.
 */ export function pathsInBand(
  paths: readonly string[],
  soundOf: (path: string) => SoundBands | undefined | null,
  volumes: BandVolumes,
  bands: readonly UserBand[],
  bandId: string,
): string[] {
  return paths.filter((path) => {
    const known = soundOf(path);
    return known !== null && activeBand(known, volumes, bands).id === bandId;
  });
}
