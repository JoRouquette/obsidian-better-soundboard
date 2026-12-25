import { describe, expect, it } from "vitest";
import {
  migratePrefsToBands,
  readLegacyTags,
  type LegacyTag,
} from "../util/bandMigration";
import {
  DEFAULT_BAND_VOLUMES,
  effectiveVolume,
  categoryOf,
} from "../util/bands";
import { SCHEMA_VERSION, sanitizePersistedData } from "../util/persistedData";
import type { TagType } from "../util/soundTags";
import {
  oldEffectiveVolume,
  oldType,
  type OldSound,
  type OldTag,
} from "./helpers/legacyTagModel";

const OLD_TAGS: OldTag[] = [
  { id: "amb", name: "Rain", type: "ambience", volume: 0.5 },
  { id: "mus", name: "Battle", type: "music", volume: 0.8 },
  { id: "fx", name: "Door", type: "effect", volume: 0.4 },
  { id: "loud", name: "Loud", type: "effect", volume: 1 },
];

const LEGACY: LegacyTag[] = OLD_TAGS.map(({ id, type, volume }) => ({
  id,
  type,
  volume,
}));

describe("readLegacyTags", () => {
  it("reads id, type and volume and falls back on an effect at volume 1", () => {
    expect(
      readLegacyTags([
        { id: "a", name: "A", type: "music", volume: 0.3 },
        { id: "b", type: "x", volume: 9 },
      ]),
    ).toEqual([
      { id: "a", type: "music", volume: 0.3 },
      { id: "b", type: "effect", volume: 1 },
    ]);
  });

  it("drops items without an id, duplicates and anything that is not a list", () => {
    expect(
      readLegacyTags([{ name: "x" }, null, "s", { id: "a" }, { id: "a" }]),
    ).toEqual([{ id: "a", type: "effect", volume: 1 }]);
    expect(readLegacyTags(undefined)).toEqual([]);
    expect(readLegacyTags({})).toEqual([]);
  });
});

describe("migratePrefsToBands", () => {
  it("gives a sound the band of its main tag and folds the volume of the tag into its own", () => {
    const out = migratePrefsToBands(
      { s: { tags: ["amb", "mus"], volume: 0.5 } },
      LEGACY,
    );
    expect(out.s).toEqual({
      tags: ["amb", "mus"],
      band: "ambience",
      volume: 0.25,
    });
  });

  it("takes the first tag that still exists as the main tag", () => {
    const out = migratePrefsToBands({ s: { tags: ["gone", "mus"] } }, LEGACY);
    expect(out.s).toEqual({
      tags: ["gone", "mus"],
      band: "music",
      volume: 0.8,
    });
  });

  it("keeps an effect in no band and drops the volume field when the result is 1", () => {
    const out = migratePrefsToBands(
      { s: { tags: ["loud"], volume: 1 }, t: { tags: ["fx"] } },
      LEGACY,
    );
    expect(out.s).toEqual({ tags: ["loud"] });
    expect(out.t).toEqual({ tags: ["fx"], volume: 0.4 });
  });

  it("leaves untouched a sound without a known tag or with a band already", () => {
    const prefs = {
      none: { volume: 0.7 },
      unknown: { tags: ["gone"], volume: 0.7 },
      done: { tags: ["mus"], band: "ambience" as const, volume: 0.7 },
    };
    expect(migratePrefsToBands(prefs, LEGACY)).toEqual(prefs);
  });

  it("does not change its input", () => {
    const prefs = { s: { tags: ["amb"], volume: 0.5 } };
    migratePrefsToBands(prefs, LEGACY);
    expect(prefs.s).toEqual({ tags: ["amb"], volume: 0.5 });
  });
});

describe("invariant against the rules of 3.1.3", () => {
  const TAG_LISTS: (string[] | undefined)[] = [
    undefined,
    [],
    ["amb"],
    ["mus"],
    ["fx"],
    ["loud"],
    ["amb", "mus"],
    ["mus", "amb", "fx"],
    ["gone"],
    ["gone", "fx"],
    ["fx", "gone", "amb"],
  ];
  const VOLUMES = [undefined, 0, 0.3, 1, 1.7, Number.NaN];

  it("a sound behaves and sounds as before, for every tag list and volume", () => {
    for (const tags of TAG_LISTS) {
      for (const volume of VOLUMES) {
        const old: OldSound = { tags, volume };
        const pref: { tags?: string[]; volume?: number; band?: TagType } = {
          tags,
          volume,
        };
        const migrated = migratePrefsToBands({ s: pref }, LEGACY).s;
        const behaviour = categoryOf(migrated, DEFAULT_BAND_VOLUMES, []);
        const loudness = effectiveVolume(
          migrated?.volume ?? 1,
          migrated,
          DEFAULT_BAND_VOLUMES,
          [],
        );
        expect(behaviour, JSON.stringify(old)).toBe(oldType(old, OLD_TAGS));
        expect(loudness, JSON.stringify(old)).toBeCloseTo(
          oldEffectiveVolume(old, OLD_TAGS),
          10,
        );
      }
    }
  });
});

describe("sanitizePersistedData with a schema 2 file", () => {
  const DEFAULTS = {
    soundTags: [] as unknown[],
    bandVolumes: { ...DEFAULT_BAND_VOLUMES },
    userBands: [] as unknown[],
  };

  it("migrates the tags to bands and keeps them as sort tags", () => {
    const data = sanitizePersistedData<
      typeof DEFAULTS,
      Record<string, unknown>,
      Record<string, unknown>,
      never
    >(
      {
        schemaVersion: 2,
        settings: { soundTags: OLD_TAGS },
        soundPrefs: {
          s: { tags: ["mus", "amb"], volume: 0.5 },
          t: { tags: ["fx"] },
        },
      },
      DEFAULTS,
    );
    expect(data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(data.settings.soundTags).toEqual(
      OLD_TAGS.map(({ id, name }) => ({ id, name })),
    );
    expect(data.settings.bandVolumes).toEqual({
      music: 1,
      ambience: 1,
      effect: 1,
    });
    expect(data.settings.userBands).toEqual([]);
    expect(data.soundPrefs).toEqual({
      s: { tags: ["mus", "amb"], band: "music", volume: 0.4 },
      t: { tags: ["fx"], volume: 0.4 },
    });
  });

  it("does not migrate a second time", () => {
    const first = sanitizePersistedData<
      typeof DEFAULTS,
      Record<string, unknown>,
      Record<string, unknown>,
      never
    >(
      {
        schemaVersion: 2,
        settings: { soundTags: OLD_TAGS },
        soundPrefs: { s: { tags: ["mus"], volume: 0.5 } },
      },
      DEFAULTS,
    );
    const second = sanitizePersistedData<
      typeof DEFAULTS,
      Record<string, unknown>,
      Record<string, unknown>,
      never
    >(JSON.parse(JSON.stringify(first)) as unknown, DEFAULTS);
    expect(second.soundPrefs).toEqual(first.soundPrefs);
    expect(second.settings).toEqual(first.settings);
  });

  it("ignores a tag that 3.1.3 dropped for its name, as the old rules did", () => {
    const settings = {
      soundTags: [
        { id: "a", name: "Rain", type: "ambience", volume: 0.5 },
        { id: "b", name: "rain", type: "music", volume: 1 },
        { id: "c", name: "  ", type: "music", volume: 0.2 },
      ],
    };
    const data = sanitizePersistedData<
      typeof DEFAULTS,
      Record<string, unknown>,
      Record<string, unknown>,
      never
    >(
      {
        schemaVersion: 2,
        settings,
        soundPrefs: {
          s: { tags: ["b", "a"] },
          t: { tags: ["c"], volume: 0.7 },
        },
      },
      DEFAULTS,
    );
    expect(data.soundPrefs).toEqual({
      s: { tags: ["a"], band: "ambience", volume: 0.5 },
      t: { volume: 0.7 },
    });
  });

  it("migrates a file of schema 0, 1 and 2 and never one of schema 3 or later", () => {
    const settings = {
      soundTags: [{ id: "mus", name: "Battle", type: "music", volume: 0.5 }],
    };
    const soundPrefs = { s: { tags: ["mus"], volume: 0.5 } };
    for (const schemaVersion of [undefined, 0, 1, 2]) {
      const data = sanitizePersistedData<
        typeof DEFAULTS,
        Record<string, unknown>,
        Record<string, unknown>,
        never
      >({ schemaVersion, settings, soundPrefs }, DEFAULTS);
      expect(data.soundPrefs, String(schemaVersion)).toEqual({
        s: { tags: ["mus"], band: "music", volume: 0.25 },
      });
    }
    for (const schemaVersion of [3, 4, 99]) {
      const data = sanitizePersistedData<
        typeof DEFAULTS,
        Record<string, unknown>,
        Record<string, unknown>,
        never
      >({ schemaVersion, settings, soundPrefs }, DEFAULTS);
      expect(data.soundPrefs, String(schemaVersion)).toEqual({
        s: { tags: ["mus"], volume: 0.5 },
      });
    }
  });

  it("keeps the bands of a schema 3 file and drops an overwrite to a missing band", () => {
    const data = sanitizePersistedData<
      typeof DEFAULTS,
      Record<string, unknown>,
      Record<string, unknown>,
      never
    >(
      {
        schemaVersion: 3,
        settings: {
          bandVolumes: { music: 0.5 },
          userBands: [
            { id: "band-1", name: "Boss", type: "music", volume: 0.7 },
          ],
        },
        soundPrefs: {
          a: { overwrite: "band-1", band: "ambience" },
          b: { overwrite: "gone", volume: 0.5 },
          c: { overwrite: "gone" },
        },
      },
      DEFAULTS,
    );
    expect(data.settings.bandVolumes).toEqual({
      music: 0.5,
      ambience: 1,
      effect: 1,
    });
    expect(data.settings.userBands).toEqual([
      { id: "band-1", name: "Boss", type: "music", volume: 0.7 },
    ]);
    expect(data.soundPrefs).toEqual({
      a: { overwrite: "band-1", band: "ambience" },
      b: { volume: 0.5 },
    });
  });
});
