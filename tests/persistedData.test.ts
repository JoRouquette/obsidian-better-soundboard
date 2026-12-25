import { describe, expect, it } from "vitest";
import {
  SCHEMA_VERSION,
  backupFileName,
  deepEqual,
  mergeWithDefaults,
  needsBackup,
  pruneEmptyEntries,
  sanitizeDurations,
  sanitizePersistedData,
  sanitizePlaylistPrefs,
  sanitizeSoundPrefs,
  schemaVersionOf,
  toPersistedObject,
} from "../util/persistedData";

const DEFAULTS = {
  soundLibraryLocation: "vault",
  rootFolder: "Soundbar",
  includeRootFiles: false,
  folders: ["TTRPG Sounds"],
  masterVolume: 1,
  duckLevel: 0.3,
  noteIconSizePx: 40,
  arrangementFirst: "default",
  folderViewModes: {} as Record<string, string>,
  nested: {
    first: { a: "", b: "" },
    second: { a: "", b: "" },
  },
};

describe("mergeWithDefaults", () => {
  it("returns the defaults for null, arrays, strings and empty objects", () => {
    for (const raw of [null, undefined, [], "x", 42, {}]) {
      expect(mergeWithDefaults(DEFAULTS, raw)).toEqual(DEFAULTS);
    }
  });

  it("keeps the duck level inside 0..1 and falls back to the default", () => {
    expect(mergeWithDefaults(DEFAULTS, { duckLevel: 5 }).duckLevel).toBe(1);
    expect(mergeWithDefaults(DEFAULTS, { duckLevel: -1 }).duckLevel).toBe(0);
    expect(mergeWithDefaults(DEFAULTS, { duckLevel: "low" }).duckLevel).toBe(
      0.3,
    );
    expect(mergeWithDefaults(DEFAULTS, { masterVolume: 0.5 }).duckLevel).toBe(
      0.3,
    );
  });

  it("does not share references with the defaults", () => {
    const merged = mergeWithDefaults(DEFAULTS, {});
    merged.folders.push("x");
    merged.nested.first.a = "red";
    expect(DEFAULTS.folders).toEqual(["TTRPG Sounds"]);
    expect(DEFAULTS.nested.first.a).toBe("");
  });

  it("deep-merges a partial nested object instead of dropping its siblings", () => {
    const merged = mergeWithDefaults(DEFAULTS, {
      nested: { first: { a: "#fff" } },
    });
    expect(merged.nested.first).toEqual({ a: "#fff", b: "" });
    expect(merged.nested.second).toEqual({ a: "", b: "" });
  });

  it("falls back to the default when the type is wrong", () => {
    const merged = mergeWithDefaults(DEFAULTS, {
      rootFolder: 12,
      includeRootFiles: "yes",
      folders: "a, b",
      masterVolume: "loud",
      nested: "red",
    });
    expect(merged).toEqual(DEFAULTS);
  });

  it("rejects NaN and Infinity", () => {
    const merged = mergeWithDefaults(DEFAULTS, {
      masterVolume: Number.NaN,
      noteIconSizePx: Infinity,
    });
    expect(merged.masterVolume).toBe(1);
    expect(merged.noteIconSizePx).toBe(40);
  });

  it("clamps numbers that have a known range", () => {
    expect(mergeWithDefaults(DEFAULTS, { masterVolume: 7 }).masterVolume).toBe(
      1,
    );
    expect(mergeWithDefaults(DEFAULTS, { masterVolume: -2 }).masterVolume).toBe(
      0,
    );
    expect(
      mergeWithDefaults(DEFAULTS, { noteIconSizePx: 0 }).noteIconSizePx,
    ).toBe(1);
  });

  it("rejects values outside an enum", () => {
    const merged = mergeWithDefaults(DEFAULTS, {
      soundLibraryLocation: "cloud",
      arrangementFirst: "sounds",
    });
    expect(merged.soundLibraryLocation).toBe("vault");
    expect(merged.arrangementFirst).toBe("sounds");
    expect(
      mergeWithDefaults(DEFAULTS, { arrangementFirst: "nowhere" })
        .arrangementFirst,
    ).toBe("default");
  });

  it("keeps only string entries in free-form records", () => {
    const merged = mergeWithDefaults(DEFAULTS, {
      folderViewModes: { A: "grid", B: 3, C: null },
    });
    expect(merged.folderViewModes).toEqual({ A: "grid" });
  });

  it("keeps unknown keys but never prototype keys", () => {
    const raw = JSON.parse(
      '{"future":1,"__proto__":{"polluted":true}}',
    ) as unknown;
    const merged = mergeWithDefaults(DEFAULTS, raw) as Record<string, unknown>;
    expect(merged.future).toBe(1);
    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("preference maps", () => {
  it("keeps valid fields, clamps volume and drops invalid ones", () => {
    const prefs = sanitizeSoundPrefs({
      "vault:a.mp3": { volume: 3, loop: "yes", unknown: 1 },
    });
    expect(prefs["vault:a.mp3"]).toEqual({ volume: 1 });
  });

  it("drops entries that end up empty and non-object entries", () => {
    const prefs = sanitizeSoundPrefs({
      a: {},
      b: "x",
      c: null,
      d: { unknown: 1 },
      e: { loop: false },
    });
    expect(Object.keys(prefs)).toEqual(["e"]);
  });

  it("drops the per-sound fields removed by the cleanup and keeps loop and volume", () => {
    const old = {
      "vault:a.mp3": {
        loop: true,
        volume: 0.4,
        fadeInMs: 2000,
        fadeOutMs: 1500,
        crossfadeMs: 800,
        loopDelaySeconds: [1, 2],
      },
      "vault:b.mp3": { fadeInMs: 100, loopDelaySeconds: [3] },
    };
    expect(sanitizeSoundPrefs(old)).toEqual({
      "vault:a.mp3": { loop: true, volume: 0.4 },
    });
  });

  it("loads a data.json of the previous version without losing what stays", () => {
    const raw = {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULTS, masterVolume: 0.3 },
      soundPrefs: {
        "vault:a.mp3": {
          volume: 0.5,
          loop: true,
          fadeOutMs: 900,
          crossfadeMs: 300,
        },
      },
      playlistPrefs: {
        "vault:Music": { shuffle: true, fadeInMs: 500, fadeOutMs: 700 },
      },
      durations: {},
    };
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    expect(loaded.soundPrefs).toEqual({
      "vault:a.mp3": { volume: 0.5, loop: true },
    });
    expect(loaded.playlistPrefs).toEqual({
      "vault:Music": { shuffle: true, fadeInMs: 500, fadeOutMs: 700 },
    });
    expect(loaded.settings.masterVolume).toBe(0.3);
  });

  it("handles playlist fields", () => {
    expect(
      sanitizePlaylistPrefs({
        p: { shuffle: true, randomSingleTrackLoop: 1, volume: 0.5 },
      }),
    ).toEqual({ p: { shuffle: true, volume: 0.5 } });
  });

  it("returns an empty map for non-objects and ignores prototype keys", () => {
    expect(sanitizeSoundPrefs(null)).toEqual({});
    expect(sanitizeSoundPrefs([1, 2])).toEqual({});
    const raw = JSON.parse('{"__proto__":{"loop":true}}') as unknown;
    expect(Object.keys(sanitizeSoundPrefs(raw))).toEqual([]);
  });

  it("pruneEmptyEntries removes lazily created empty entries without mutating", () => {
    const map = { a: {}, b: { loop: true } };
    expect(pruneEmptyEntries(map)).toEqual({ b: { loop: true } });
    expect(Object.keys(map)).toEqual(["a", "b"]);
  });
});

describe("sanitizeDurations", () => {
  it("keeps complete entries only", () => {
    const d = sanitizeDurations({
      ok: { seconds: 3.5, mtime: 1, size: 2, extra: "x" },
      noSize: { seconds: 1, mtime: 1 },
      negative: { seconds: -1, mtime: 1, size: 1 },
      nan: { seconds: Number.NaN, mtime: 1, size: 1 },
    });
    expect(d).toEqual({ ok: { seconds: 3.5, mtime: 1, size: 2 } });
  });
});

describe("sanitizePersistedData", () => {
  it("builds a complete data set from nothing", () => {
    const d = sanitizePersistedData(null, DEFAULTS);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.settings).toEqual(DEFAULTS);
    expect(d.soundPrefs).toEqual({});
    expect(d.durations).toEqual({});
  });

  it("upgrades a file without schemaVersion and keeps its valid content", () => {
    const d = sanitizePersistedData(
      {
        settings: { rootFolder: "Audio" },
        soundPrefs: { "vault:a.mp3": { volume: 0.4 }, "vault:empty.mp3": {} },
      },
      DEFAULTS,
    );
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.settings.rootFolder).toBe("Audio");
    expect(d.soundPrefs).toEqual({ "vault:a.mp3": { volume: 0.4 } });
  });

  it("never lowers a newer schemaVersion", () => {
    expect(
      sanitizePersistedData({ schemaVersion: 99 }, DEFAULTS).schemaVersion,
    ).toBe(99);
  });

  it("survives a corrupted file", () => {
    const d = sanitizePersistedData(
      {
        settings: 5,
        soundPrefs: [],
        playlistPrefs: "x",
        durations: 1,
        schemaVersion: "two",
      },
      DEFAULTS,
    );
    expect(d.settings).toEqual(DEFAULTS);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
  });
});
describe("deepEqual and stability", () => {
  it("ignores key order but not values", () => {
    expect(
      deepEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }),
    ).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqual(null, {})).toBe(false);
  });

  it("a valid file written in another field order is not seen as corrected", () => {
    const raw = {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULTS },
      soundPrefs: { "vault:a.mp3": { volume: 0.5, loop: true } },
      playlistPrefs: {},
      durations: {},
      collections: { favorites: [], recents: [], scenes: [], dockPaths: [] },
    };
    expect(
      deepEqual(raw, toPersistedObject(sanitizePersistedData(raw, DEFAULTS))),
    ).toBe(true);
  });

  it("sanitizing is idempotent", () => {
    const once = sanitizePersistedData(
      {
        settings: { masterVolume: 9, rootFolder: 1 },
        soundPrefs: { a: { volume: 5, junk: 1 } },
      },
      DEFAULTS,
    );
    expect(deepEqual(once, sanitizePersistedData(once, DEFAULTS))).toBe(true);
  });
});
describe("tags in data.json", () => {
  const WITH_TAGS = {
    ...DEFAULTS,
    soundTags: [] as unknown[],
    replaceAmbience: true,
  };

  it("reads tag definitions as sort tags and drops invalid ones", () => {
    const merged = mergeWithDefaults(WITH_TAGS, {
      soundTags: [
        { id: "a", name: "Rain", type: "ambience", volume: 0.5 },
        { id: "", name: "x" },
        3,
      ],
    });
    expect(merged.soundTags).toEqual([{ id: "a", name: "Rain" }]);
    expect(
      mergeWithDefaults(WITH_TAGS, { soundTags: "nope" }).soundTags,
    ).toEqual([]);
    expect(mergeWithDefaults(WITH_TAGS, {}).replaceAmbience).toBe(true);
  });

  it("keeps the tags of a sound as a clean list of strings", () => {
    const prefs = sanitizeSoundPrefs({
      one: { tags: ["a", "a", "b", 3, ""], volume: 0.5 },
      two: { tags: "a" },
      three: { tags: [] },
    });
    expect(prefs).toEqual({ one: { tags: ["a", "b"], volume: 0.5 } });
  });

  it("drops from the sounds the tags that no longer exist", () => {
    const data = sanitizePersistedData(
      {
        schemaVersion: SCHEMA_VERSION,
        settings: { soundTags: [{ id: "a", name: "Rain" }] },
        soundPrefs: {
          one: { tags: ["gone", "a"] },
          two: { tags: ["gone"], loop: true },
        },
      },
      WITH_TAGS,
    );
    expect(data.soundPrefs).toEqual({
      one: { tags: ["a"] },
      two: { loop: true },
    });
  });

  it("loads an old data.json without tags and keeps everything else", () => {
    const data = sanitizePersistedData(
      {
        settings: { masterVolume: 0.4, ambienceVolume: 0.7 },
        soundPrefs: { one: { loop: true, volume: 0.5 } },
      },
      WITH_TAGS,
    );
    expect(data.settings.soundTags).toEqual([]);
    expect(data.settings.masterVolume).toBe(0.4);
    expect(data.soundPrefs).toEqual({ one: { loop: true, volume: 0.5 } });
  });
});

describe("collections in data.json", () => {
  it("an old file without collections gets empty ones", () => {
    const d = sanitizePersistedData({ settings: {}, soundPrefs: {} }, DEFAULTS);
    expect(d.collections).toEqual({
      favorites: [],
      recents: [],
      scenes: [],
      dockPaths: [],
    });
  });

  it("keeps valid favourites, scenes and dock, and drops the garbage", () => {
    const d = sanitizePersistedData(
      {
        collections: {
          favorites: ["a.mp3", 4, "a.mp3"],
          recents: "nope",
          scenes: [
            { id: "scene-1", name: "Tavern", paths: ["a.mp3"] },
            { id: 3 },
          ],
          dockPaths: ["b.mp3"],
        },
      },
      DEFAULTS,
    );
    expect(d.collections).toEqual({
      favorites: ["a.mp3"],
      recents: [],
      scenes: [{ id: "scene-1", name: "Tavern", paths: ["a.mp3"] }],
      dockPaths: ["b.mp3"],
    });
  });
});

describe("schema 2: backup and unknown keys", () => {
  it("asks for a backup of a file from an older schema that holds data", () => {
    expect(
      needsBackup({ schemaVersion: 1, settings: { masterVolume: 0.5 } }),
    ).toBe(true);
    expect(needsBackup({ settings: {} })).toBe(true);
  });

  it("asks for a backup of a schema 2 file, before the bands replace its tags", () => {
    expect(needsBackup({ schemaVersion: 2, settings: { soundTags: [] } })).toBe(
      true,
    );
  });

  it("names the copy after the schema it holds, so a later upgrade never reuses it", () => {
    expect(backupFileName({ schemaVersion: 2 })).toBe("data.json.v2.bak");
    expect(backupFileName({ schemaVersion: 1 })).toBe("data.json.v1.bak");
    expect(backupFileName({ settings: {} })).toBe("data.json.v0.bak");
    expect(backupFileName(null)).toBe("data.json.v0.bak");
  });

  it("reads the schema of a file, 0 when it says nothing", () => {
    expect(schemaVersionOf({ schemaVersion: 2 })).toBe(2);
    expect(schemaVersionOf({ schemaVersion: "2" })).toBe(0);
    expect(schemaVersionOf(null)).toBe(0);
    expect(schemaVersionOf([])).toBe(0);
  });

  it("asks for a backup of a newer file, and for none of a current, empty or unusable one", () => {
    expect(
      needsBackup({ schemaVersion: SCHEMA_VERSION + 1, settings: {} }),
    ).toBe(true);
    expect(backupFileName({ schemaVersion: SCHEMA_VERSION + 1 })).toBe(
      `data.json.v${SCHEMA_VERSION + 1}.bak`,
    );
    expect(needsBackup({ schemaVersion: SCHEMA_VERSION, settings: {} })).toBe(
      false,
    );
    expect(needsBackup({ schemaVersion: 99 })).toBe(true);
    expect(needsBackup({})).toBe(false);
    expect(needsBackup(null)).toBe(false);
    expect(needsBackup("text")).toBe(false);
  });

  it("keeps the top-level keys it does not know, written back as they were", () => {
    const raw = {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULTS },
      soundPrefs: {},
      playlistPrefs: {},
      durations: {},
      collections: { favorites: [], recents: [], scenes: [], dockPaths: [] },
      futureFeature: { enabled: true },
    };
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    expect(loaded.unknownKeys).toEqual({ futureFeature: { enabled: true } });
    const written = toPersistedObject(loaded);
    expect(written.futureFeature).toEqual({ enabled: true });
    expect(deepEqual(raw, written)).toBe(true);
  });

  it("never keeps a dangerous key", () => {
    const raw: unknown = JSON.parse(
      '{"__proto__": {"x": 1}, "constructor": 2, "ok": 3}',
    );
    expect(sanitizePersistedData(raw, DEFAULTS).unknownKeys).toEqual({ ok: 3 });
  });
});

describe("schema 4: the tile and style settings are dropped", () => {
  const REMOVED_KEYS = [
    "tileSizingMode",
    "tileAspectRatioPreset",
    "tileHeightPx",
    "style",
  ];
  const REMOVED_VALUES = {
    tileSizingMode: "aspect-ratio",
    tileAspectRatioPreset: "4:3",
    tileHeightPx: 140,
    style: {
      sounds: { cardBg: "#123456", cardBorder: "red" },
      ambience: { buttonColor: "blue" },
    },
  };
  const KEPT = { masterVolume: 0.3, rootFolder: "Audio", noteIconSizePx: 64 };
  const collections = {
    favorites: [],
    recents: [],
    scenes: [],
    dockPaths: [],
  };

  function fileV3(settings: Record<string, unknown>) {
    return {
      schemaVersion: 3,
      settings,
      soundPrefs: { "vault:a.mp3": { volume: 0.5, loop: true } },
      playlistPrefs: {},
      durations: {},
      collections,
    };
  }

  it("moves to the current schema", () => {
    expect(SCHEMA_VERSION).toBe(5);
  });

  it("drops the four keys of a schema 3 file and keeps the other settings", () => {
    const raw = fileV3({ ...DEFAULTS, ...KEPT, ...REMOVED_VALUES });
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    for (const key of REMOVED_KEYS) {
      expect(loaded.settings, key).not.toHaveProperty(key);
    }
    expect(loaded.settings).toEqual({ ...DEFAULTS, ...KEPT });
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded.soundPrefs).toEqual({
      "vault:a.mp3": { volume: 0.5, loop: true },
    });

    const written = toPersistedObject(loaded);
    expect(written.schemaVersion).toBe(SCHEMA_VERSION);
    expect(written.settings).toEqual({ ...DEFAULTS, ...KEPT });
    expect(deepEqual(raw, written)).toBe(false);
  });

  it("asks for a backup named data.json.v3.bak for a schema 3 file", () => {
    const raw = fileV3({ ...DEFAULTS, ...REMOVED_VALUES });
    expect(needsBackup(raw)).toBe(true);
    expect(backupFileName(raw)).toBe("data.json.v3.bak");
  });

  it("drops the four keys even when their values are corrupted", () => {
    const raw = fileV3({
      ...DEFAULTS,
      ...KEPT,
      tileSizingMode: 7,
      tileAspectRatioPreset: null,
      tileHeightPx: "tall",
      style: "red",
    });
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    for (const key of REMOVED_KEYS) {
      expect(loaded.settings, key).not.toHaveProperty(key);
    }
    expect(loaded.settings).toEqual({ ...DEFAULTS, ...KEPT });

    const nonFinite = fileV3({
      ...DEFAULTS,
      tileHeightPx: Number.NaN,
      style: [1, 2],
    });
    const cleaned = sanitizePersistedData(nonFinite, DEFAULTS);
    expect(cleaned.settings).toEqual(DEFAULTS);
  });

  it("drops the four keys of a file older than schema 3 too", () => {
    const loaded = sanitizePersistedData(
      { schemaVersion: 2, settings: { ...KEPT, ...REMOVED_VALUES } },
      DEFAULTS,
    );
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded.settings).toEqual({ ...DEFAULTS, ...KEPT });
  });

  it.each([undefined, 0, 1, 2])(
    "drops the four keys of a file with schema %s and moves it to the current schema",
    (schemaVersion) => {
      const loaded = sanitizePersistedData(
        { schemaVersion, settings: { ...KEPT, ...REMOVED_VALUES } },
        DEFAULTS,
      );
      for (const key of REMOVED_KEYS) {
        expect(loaded.settings, key).not.toHaveProperty(key);
      }
      expect(loaded.settings).toEqual({ ...DEFAULTS, ...KEPT });
      expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    },
  );

  // The purge runs once, when a file older than schema 4 is read: it is not replayed on a schema 4 file.
  it("keeps the four keys of a schema 4 file, with a backup for schema 5", () => {
    const raw = {
      schemaVersion: 4,
      settings: { ...DEFAULTS, ...REMOVED_VALUES },
      soundPrefs: {},
      playlistPrefs: {},
      durations: {},
      collections,
    };
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    for (const key of REMOVED_KEYS) {
      expect(loaded.settings, key).toHaveProperty(key);
    }
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(needsBackup(raw)).toBe(true);
  });

  it("keeps the four keys of a file from a newer schema and asks for a backup", () => {
    const raw = {
      schemaVersion: 6,
      settings: { ...DEFAULTS, ...REMOVED_VALUES },
      soundPrefs: {},
      playlistPrefs: {},
      durations: {},
      collections,
    };
    const loaded = sanitizePersistedData(raw, DEFAULTS);
    for (const key of REMOVED_KEYS) {
      expect(loaded.settings, key).toHaveProperty(key);
    }
    expect(loaded.schemaVersion).toBe(6);
    expect(needsBackup(raw)).toBe(true);
    expect(backupFileName(raw)).toBe("data.json.v6.bak");
  });

  it("leaves a clean current file unchanged and without backup", () => {
    const raw = {
      schemaVersion: SCHEMA_VERSION,
      settings: { ...DEFAULTS, ...KEPT },
      soundPrefs: { "vault:a.mp3": { volume: 0.5, loop: true } },
      playlistPrefs: {},
      durations: {},
      collections,
    };
    expect(needsBackup(raw)).toBe(false);
    expect(
      deepEqual(raw, toPersistedObject(sanitizePersistedData(raw, DEFAULTS))),
    ).toBe(true);
  });
});
