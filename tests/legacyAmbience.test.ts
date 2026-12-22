import { describe, expect, it } from "vitest";
import {
  isLegacyAmbiencePath,
  legacyAmbienceVolume,
  migrateAmbienceFolders,
} from "../util/legacyAmbience";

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

  it("puts the sounds under the folder in the ambience band at the old global volume", () => {
    const out = migrateAmbienceFolders({
      prefs: {},
      paths,
      keyOf,
      volume: 0.4,
    });
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({
      band: "ambience",
      volume: 0.4,
    });
    expect(out.prefs[keyOf("Ambience/wind.mp3")]).toEqual({
      band: "ambience",
      volume: 0.4,
    });
    expect(out.prefs[keyOf("Fx/hit.mp3")]).toBeUndefined();
    expect(out.moved).toBe(2);
  });

  it("multiplies the volume of the sound and drops the field when the result is 1", () => {
    const prefs = { [keyOf("Ambience/rain.mp3")]: { volume: 0.5, loop: true } };
    const out = migrateAmbienceFolders({ prefs, paths, keyOf, volume: 0.5 });
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({
      band: "ambience",
      volume: 0.25,
      loop: true,
    });
    const plain = migrateAmbienceFolders({
      prefs: {},
      paths,
      keyOf,
      volume: undefined,
    });
    expect(plain.prefs[keyOf("Ambience/rain.mp3")]).toEqual({
      band: "ambience",
    });
  });

  it("leaves a sound that already has a tag or a band", () => {
    const prefs = {
      [keyOf("Ambience/rain.mp3")]: { tags: ["tag-1"] },
      [keyOf("Ambience/wind.mp3")]: { band: "music" as const },
    };
    const out = migrateAmbienceFolders({ prefs, paths, keyOf, volume: 0.3 });
    expect(out.prefs).toEqual(prefs);
    expect(out.moved).toBe(0);
  });

  it("does not change its input", () => {
    const prefs = { [keyOf("Ambience/rain.mp3")]: { volume: 0.5 } };
    migrateAmbienceFolders({ prefs, paths, keyOf, volume: 0.5 });
    expect(prefs[keyOf("Ambience/rain.mp3")]).toEqual({ volume: 0.5 });
  });

  it("moves nothing when no sound lives under an ambience folder", () => {
    const out = migrateAmbienceFolders({
      prefs: {},
      paths: ["Fx/hit.mp3"],
      keyOf,
      volume: 1,
    });
    expect(out.prefs).toEqual({});
    expect(out.moved).toBe(0);
  });

  it("clamps a bad volume", () => {
    const out = migrateAmbienceFolders({ prefs: {}, paths, keyOf, volume: 7 });
    expect(out.prefs[keyOf("Ambience/rain.mp3")]).toEqual({ band: "ambience" });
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
