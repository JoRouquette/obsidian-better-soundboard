/**
 * Validation and migration of data.json. Pure module (no Obsidian API).
 *
 * data.json is user-editable and can be partial or from an older version, so
 * every value is checked against the shape of the defaults instead of being
 * trusted. Invalid values fall back to the default; numbers with a known range
 * are clamped; empty preference entries are dropped.
 */

import { sanitizeCollections, type Collections } from "./collections";
import {
  keepKnownBands,
  sanitizeBandVolumes,
  sanitizeUserBands,
} from "./bands";
import { migratePrefsToBands, readLegacyTags } from "./bandMigration";
import {
  isTagType,
  keepKnownTags,
  sanitizeTags,
  type TagType,
} from "./soundTags";

/**
 * 2: tags, collections and the cleanup of the per-sound fields.
 * 3: bands (volume per band, default band and overwrite per sound); the tags become sort tags.
 * 4: the tile and style settings are dropped.
 * 5: a tag can be under another one (parentId).
 * A file written by an older version is copied to data.json.v<version>.bak once, before it is rewritten.
 */
export const SCHEMA_VERSION = 6;

/** Settings dropped by schema 4: mergeWithDefaults keeps unknown keys, so they are removed on purpose. */
const SETTINGS_DROPPED_IN_4 = new Set([
  "tileSizingMode",
  "tileAspectRatioPreset",
  "tileHeightPx",
  "style",
]);

/** Top-level keys this version writes itself; any other key of the file is kept as it is. */
const KNOWN_TOP_KEYS = new Set([
  "schemaVersion",
  "settings",
  "soundPrefs",
  "playlistPrefs",
  "durations",
  "collections",
  "unknownKeys",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const ENUMS: Record<string, readonly string[]> = {
  locale: ["system", "en", "fr"],
  soundLibraryLocation: ["vault", "external"],
  arrangementFirst: ["default", "sounds", "ambience", "playlists"],
  arrangementSecond: ["default", "sounds", "ambience", "playlists"],
  arrangementThird: ["default", "sounds", "ambience", "playlists"],
};

const RANGES: Record<string, readonly [number, number]> = {
  masterVolume: [0, 1],
  duckLevel: [0, 1],
  defaultFadeInMs: [0, Number.POSITIVE_INFINITY],
  defaultFadeOutMs: [0, Number.POSITIVE_INFINITY],
  stopAllFadeOutMs: [0, Number.POSITIVE_INFINITY],
  mediaElementThresholdMB: [0, Number.POSITIVE_INFINITY],
  maxAudioCacheMB: [0, Number.POSITIVE_INFINITY],
  noteIconSizePx: [1, Number.POSITIVE_INFINITY],
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function clamp(n: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, n));
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Merges `raw` over `defaults`, keeping only values of the expected type. */
export function mergeWithDefaults<T extends object>(
  defaults: T,
  raw: unknown,
): T {
  const source = isRecord(raw) ? raw : {};
  const out: Record<string, unknown> = {};
  const defs = defaults as Record<string, unknown>;

  for (const key of Object.keys(defs)) {
    const def = defs[key];
    const value = source[key];
    out[key] = mergeValue(key, def, value);
  }

  // Keys the defaults do not know (optional fields, newer versions) are kept.
  for (const key of Object.keys(source)) {
    if (
      FORBIDDEN_KEYS.has(key) ||
      Object.prototype.hasOwnProperty.call(defs, key)
    )
      continue;
    out[key] = source[key];
  }

  return out as T;
}

function mergeValue(key: string, def: unknown, value: unknown): unknown {
  // Tag definitions are objects: they have their own reader.
  if (key === "soundTags") return sanitizeTags(value);
  if (key === "bandVolumes") return sanitizeBandVolumes(value);
  if (key === "userBands") return sanitizeUserBands(value);
  if (value === undefined) return clone(def);

  if (Array.isArray(def)) {
    if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
      return [...value];
    }
    return clone(def);
  }

  if (isRecord(def)) {
    if (Object.keys(def).length === 0) {
      return isRecord(value) ? sanitizeStringRecord(value) : {};
    }
    return mergeWithDefaults(def, value);
  }

  if (typeof def === "number") {
    if (!isFiniteNumber(value)) return def;
    const range = RANGES[key];
    return range ? clamp(value, range) : value;
  }

  if (typeof def === "string") {
    if (typeof value !== "string") return def;
    const allowed = ENUMS[key];
    return allowed && !allowed.includes(value) ? def : value;
  }

  if (typeof def === "boolean") {
    return typeof value === "boolean" ? value : def;
  }

  return clone(def);
}

/** Free-form `Record<string, string>` such as folderViewModes. */
function sanitizeStringRecord(
  value: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

type FieldKind =
  "boolean" | "volume" | "nonNegative" | "stringList" | "tagType" | "id";

const SOUND_FIELDS: Record<string, FieldKind> = {
  loop: "boolean",
  volume: "volume",
  tags: "stringList",
  band: "tagType",
  overwrite: "id",
};

const PLAYLIST_FIELDS: Record<string, FieldKind> = {
  loop: "boolean",
  shuffle: "boolean",
  randomSingleTrackLoop: "boolean",
  volume: "volume",
  fadeInMs: "nonNegative",
  fadeOutMs: "nonNegative",
};

function sanitizeField(kind: FieldKind, value: unknown): unknown {
  switch (kind) {
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "volume":
      return isFiniteNumber(value) ? clamp(value, [0, 1]) : undefined;
    case "nonNegative":
      return isFiniteNumber(value) ? Math.max(0, value) : undefined;
    case "tagType":
      return isTagType(value) ? value : undefined;
    case "id":
      return typeof value === "string" && value.trim() !== ""
        ? value.trim()
        : undefined;
    case "stringList": {
      if (!Array.isArray(value)) return undefined;
      const ids = value.filter(
        (v): v is string => typeof v === "string" && v !== "",
      );
      const unique = ids.filter((v, i) => ids.indexOf(v) === i);
      return unique.length > 0 ? unique : undefined;
    }
  }
}

function sanitizePrefMap<T extends object>(
  raw: unknown,
  fields: Record<string, FieldKind>,
): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isRecord(raw)) return out;

  for (const [key, entry] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(key) || !isRecord(entry)) continue;
    const clean: Record<string, unknown> = {};
    for (const [field, kind] of Object.entries(fields)) {
      const v = sanitizeField(kind, entry[field]);
      if (v !== undefined) clean[field] = v;
    }
    if (Object.keys(clean).length > 0) out[key] = clean as T;
  }
  return out;
}

export function sanitizeSoundPrefs<T extends object>(
  raw: unknown,
): Record<string, T> {
  return sanitizePrefMap<T>(raw, SOUND_FIELDS);
}

export function sanitizePlaylistPrefs<T extends object>(
  raw: unknown,
): Record<string, T> {
  return sanitizePrefMap<T>(raw, PLAYLIST_FIELDS);
}

export interface DurationLike {
  seconds: number;
  mtime: number;
  size: number;
}

export function sanitizeDurations<T extends DurationLike>(
  raw: unknown,
): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isRecord(raw)) return out;

  for (const [key, entry] of Object.entries(raw)) {
    if (FORBIDDEN_KEYS.has(key) || !isRecord(entry)) continue;
    const { seconds, mtime, size } = entry;
    if (
      isFiniteNumber(seconds) &&
      seconds >= 0 &&
      isFiniteNumber(mtime) &&
      isFiniteNumber(size)
    ) {
      out[key] = { seconds, mtime, size } as T;
    }
  }
  return out;
}

/** Copy of a preference map without the empty entries created by lazy reads. */
export function pruneEmptyEntries<T extends object>(
  map: Record<string, T>,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(map)) {
    if (Object.keys(entry).length > 0) out[key] = entry;
  }
  return out;
}

export interface SanitizedData<
  S,
  SP extends object,
  PP extends object,
  D extends DurationLike,
> {
  schemaVersion: number;
  settings: S;
  soundPrefs: Record<string, SP>;
  playlistPrefs: Record<string, PP>;
  durations: Record<string, D>;
  collections: Collections;
  /** Top-level keys written by another version: kept untouched so a downgrade loses nothing. */
  unknownKeys: Record<string, unknown>;
}

/** The schema a file was written with; 0 when it says nothing. */
export function schemaVersionOf(raw: unknown): number {
  return isRecord(raw) && isFiniteNumber(raw.schemaVersion)
    ? raw.schemaVersion
    : 0;
}

/** True when the file comes from an older schema and holds data worth a copy before the rewrite. */
export function needsBackup(raw: unknown): boolean {
  if (!isRecord(raw) || Object.keys(raw).length === 0) return false;
  // A file of a newer schema is copied too: this code keeps only the fields it knows.
  return schemaVersionOf(raw) !== SCHEMA_VERSION;
}

/** Name of the copy of a file of an older schema: one per version, so a later upgrade never reuses it. */
export function backupFileName(raw: unknown): string {
  return `data.json.v${Math.max(0, Math.floor(schemaVersionOf(raw)))}.bak`;
}

/** The object written to data.json: the sanitized sections plus the keys this version does not know. */
export function toPersistedObject<
  S,
  SP extends object,
  PP extends object,
  D extends DurationLike,
>(data: SanitizedData<S, SP, PP, D>): Record<string, unknown> {
  const { unknownKeys, ...known } = data;
  return { ...unknownKeys, ...known };
}

/** Turns whatever `loadData()` returned into a complete, valid data set. */
export function sanitizePersistedData<
  S extends object,
  SP extends object,
  PP extends object,
  D extends DurationLike,
>(raw: unknown, defaultSettings: S): SanitizedData<S, SP, PP, D> {
  const source = isRecord(raw) ? raw : {};
  const previous = isFiniteNumber(source.schemaVersion)
    ? source.schemaVersion
    : 0;

  const merged = mergeWithDefaults(defaultSettings, source.settings);
  const settings: S =
    previous < 4
      ? (Object.fromEntries(
          Object.entries(merged).filter(
            ([key]) => !SETTINGS_DROPPED_IN_4.has(key),
          ),
        ) as S)
      : merged;
  const tags = sanitizeTags((settings as { soundTags?: unknown }).soundTags);
  const userBands = sanitizeUserBands(
    (settings as { userBands?: unknown }).userBands,
  );
  // Schema 2 gave each tag a type and a volume: they move to the bands of the sounds.
  // Only the tags that 3.1.3 itself kept count: sanitizeTags drops an empty or a repeated name.
  const legacyTags =
    previous < 3
      ? readLegacyTags(
          isRecord(source.settings) ? source.settings.soundTags : undefined,
        ).filter((legacy) => tags.some((tag) => tag.id === legacy.id))
      : [];
  type Pref = SP & {
    tags?: string[];
    band?: TagType;
    overwrite?: string;
    volume?: number;
  };
  const rawPrefs = sanitizeSoundPrefs<Pref>(source.soundPrefs);
  const prefs: Record<string, Pref> =
    previous < 3 ? migratePrefsToBands(rawPrefs, legacyTags) : rawPrefs;
  const unknownKeys: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    if (!KNOWN_TOP_KEYS.has(key) && !FORBIDDEN_KEYS.has(key))
      unknownKeys[key] = source[key];
  }

  return {
    schemaVersion: Math.max(previous, SCHEMA_VERSION),
    settings,
    // A sound only keeps the tags that exist.
    soundPrefs: pruneEmptyEntries(
      keepKnownBands(keepKnownTags(prefs, tags), userBands),
    ),
    playlistPrefs: sanitizePlaylistPrefs<PP>(source.playlistPrefs),
    durations: sanitizeDurations<D>(source.durations),
    collections: sanitizeCollections(source.collections),
    unknownKeys,
  };
}

/** Structural equality that ignores key order (used to detect real corrections). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => deepEqual(v, b[i]))
    );
  }
  if (typeof a === "object" && typeof b === "object") {
    const ra = a as Record<string, unknown>;
    const rb = b as Record<string, unknown>;
    const ka = Object.keys(ra);
    if (ka.length !== Object.keys(rb).length) return false;
    return ka.every(
      (k) =>
        Object.prototype.hasOwnProperty.call(rb, k) && deepEqual(ra[k], rb[k]),
    );
  }
  return false;
}
