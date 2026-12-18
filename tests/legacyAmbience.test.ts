import { describe, expect, it } from "vitest";
import {
  AMBIENCE_TAG_NAME,
  isLegacyAmbiencePath,
  legacyAmbienceVolume,
  migrateAmbienceFolders,
} from "../util/legacyAmbience";
import type { SoundTag } from "../util/soundTags";

const keyOf = (path: string): string => `vault:${path}`;

describe("isLegacyAmbiencePath", () => {
  it("matches a sound under a folder named ambience, whatever the case", () => {
    expect(isLegacyAmbiencePath("Sounds/Ambience/rain.mp3")).toBe(true);
    expect(isLegacyAmbiencePath("ambience/rain.mp3")).toBe(true);
  });

  it("matches a Windows path", () => {
    expect(isLegacyAmbiencePath("C:\\Sons\\Ambience\\rain.mp3")).toBe(true);
  });

  it("does not match other names or the file name", () => {
    expect(isLegacyAmbiencePath("Sounds/Ambiences/rain.mp3")).toBe(false);
    expect(isLegacyAmbiencePath("Sounds/ambience")).toBe(false);
    expect(isLegacyAmbiencePath("Sounds/hit.mp3")).toBe(false);
  });
});

describe("migrateAmbienceFolders", () => {
  const paths = ["Ambience/rain.mp3", "Ambience/wind.mp3", "Fx/hit.mp3"];

  it("creates the tag with the old volume and tags the sounds under the folder", () => {
    const out = migrateAmbienceFolders({ tags: [], prefs: {}, paths, keyOf, volume: 0.4 });
    expect(out.tags).toEqual([{ id: "tag-1", name: AMBIENCE_TAG_NAME, type: "ambience", volume: 0.4 }]);
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({ tags: ["tag-1"] });
    expect(out.prefs[keyOf("Ambience/wind.mp3")]).toEqual({ tags: ["tag-1"] });
    expect(out.prefs[keyOf("Fx/hit.mp3")]).toBeUndefined();
    expect(out.tagged).toBe(2);
  });

  it("keeps the other fields of a sound and leaves a sound that already has a tag", () => {
    const tags: SoundTag[] = [{ id: "tag-1", name: "Storm", type: "effect", volume: 1 }];
    const prefs = {
      [keyOf("Ambience/rain.mp3")]: { volume: 0.5 },
      [keyOf("Ambience/wind.mp3")]: { tags: ["tag-1"] },
    };
    const out = migrateAmbienceFolders({ tags, prefs, paths, keyOf, volume: undefined });
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({ volume: 0.5, tags: ["tag-2"] });
    expect(out.prefs[keyOf("Ambience/wind.mp3")]).toEqual({ tags: ["tag-1"] });
    expect(out.tags).toHaveLength(2);
    expect(out.tags[1]?.volume).toBe(1);
    expect(out.tagged).toBe(1);
  });

  it("reuses a tag already named Ambience", () => {
    const tags: SoundTag[] = [{ id: "tag-9", name: "ambience", type: "ambience", volume: 0.7 }];
    const out = migrateAmbienceFolders({ tags, prefs: {}, paths, keyOf, volume: 0.2 });
    expect(out.tags).toEqual(tags);
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({ tags: ["tag-9"] });
  });

  it("does not reuse a tag named Ambience that is not an ambience", () => {
    const tags: SoundTag[] = [{ id: "tag-1", name: "Ambience", type: "effect", volume: 1 }];
    const out = migrateAmbienceFolders({ tags, prefs: {}, paths, keyOf, volume: 1 });
    expect(out.tags[1]).toMatchObject({ name: "Ambience (folders)", type: "ambience" });
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({ tags: [out.tags[1]?.id] });
  });

  it("creates nothing when no sound lives under an ambience folder", () => {
    const out = migrateAmbienceFolders({ tags: [], prefs: {}, paths: ["Fx/hit.mp3"], keyOf, volume: 1 });
    expect(out.tags).toEqual([]);
    expect(out.tagged).toBe(0);
  });

  it("clamps a bad volume", () => {
    const out = migrateAmbienceFolders({ tags: [], prefs: {}, paths, keyOf, volume: 7 });
    expect(out.tags[0]?.volume).toBe(1);
  });
});

describe("legacyAmbienceVolume", () => {
  it("reads the old global volume of a saved settings object", () => {
    expect(legacyAmbienceVolume({ ambienceVolume: 0.3 })).toBe(0.3);
  });

  it("returns undefined when there is none", () => {
    expect(legacyAmbienceVolume({})).toBeUndefined();
    expect(legacyAmbienceVolume(null)).toBeUndefined();
  });
});
