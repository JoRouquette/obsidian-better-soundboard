import { describe, expect, it } from "vitest";
import {
  DEFAULT_BAND_VOLUMES,
  activeBand,
  addBand,
  bandIdOf,
  categoryOf,
  effectiveVolume,
  keepKnownBands,
  newBandId,
  pathsInBand,
  removeBand,
  renameBand,
  sanitizeBandVolumes,
  sanitizeUserBands,
  setBandType,
  setBandVolume,
  type BandVolumes,
  type UserBand,
} from "../util/bands";

const VOLUMES: BandVolumes = { music: 0.8, ambience: 0.5, effect: 1 };
const BANDS: UserBand[] = [
  { id: "band-1", name: "Boss", type: "music", volume: 0.6 },
  { id: "band-2", name: "Wind", type: "ambience", volume: 0.25 },
];

describe("sanitizeBandVolumes", () => {
  it("falls back on 1 for anything that is not a volume and clamps the rest", () => {
    expect(sanitizeBandVolumes(undefined)).toEqual(DEFAULT_BAND_VOLUMES);
    expect(sanitizeBandVolumes("x")).toEqual(DEFAULT_BAND_VOLUMES);
    expect(
      sanitizeBandVolumes({ music: 3, ambience: -1, effect: "loud" }),
    ).toEqual({
      music: 1,
      ambience: 0,
      effect: 1,
    });
    expect(sanitizeBandVolumes({ music: 0.3, extra: 0.1 })).toEqual({
      music: 0.3,
      ambience: 1,
      effect: 1,
    });
  });

  it("does not share the default object", () => {
    const out = sanitizeBandVolumes({});
    out.music = 0;
    expect(DEFAULT_BAND_VOLUMES.music).toBe(1);
  });
});

describe("sanitizeUserBands", () => {
  it("returns an empty list for anything that is not a list", () => {
    for (const raw of [null, undefined, {}, "x", 4])
      expect(sanitizeUserBands(raw)).toEqual([]);
  });

  it("drops invalid items, duplicate ids and names, and the names and ids of the default bands", () => {
    const out = sanitizeUserBands([
      { id: "band-1", name: "Boss", type: "music", volume: 0.6 },
      { id: "band-1", name: "Other", type: "music", volume: 1 },
      { id: "band-2", name: "boss", type: "music", volume: 1 },
      { id: "band-3", name: "Music", type: "music", volume: 1 },
      { id: "music", name: "Mine", type: "music", volume: 1 },
      { id: "", name: "No id" },
      { id: "band-4", name: "   " },
      "junk",
      null,
    ]);
    expect(out).toEqual([
      { id: "band-1", name: "Boss", type: "music", volume: 0.6 },
    ]);
  });

  it("falls back on an effect at volume 1 and clamps the volume", () => {
    expect(
      sanitizeUserBands([{ id: "x", name: "A", type: "loud", volume: "high" }]),
    ).toEqual([{ id: "x", name: "A", type: "effect", volume: 1 }]);
    expect(
      sanitizeUserBands([{ id: "x", name: "A", volume: 9 }])[0]?.volume,
    ).toBe(1);
    expect(
      sanitizeUserBands([{ id: "x", name: "A", volume: -3 }])[0]?.volume,
    ).toBe(0);
  });
});

describe("band list edits", () => {
  it("adds a band with a fresh id and an effect type by default", () => {
    const added = addBand(BANDS, " Storm ");
    expect(added).toHaveLength(3);
    expect(added[2]).toEqual({
      id: "band-3",
      name: "Storm",
      type: "effect",
      volume: 1,
    });
    expect(addBand(BANDS, "Rain", "ambience")[2]?.type).toBe("ambience");
  });

  it("rejects an empty name, a used name and the name of a default band", () => {
    expect(addBand(BANDS, "  ")).toEqual(BANDS);
    expect(addBand(BANDS, "BOSS")).toEqual(BANDS);
    expect(addBand(BANDS, "ambience")).toEqual(BANDS);
  });

  it("picks an id that is not in use", () => {
    expect(
      newBandId([{ id: "band-2", name: "x", type: "effect", volume: 1 }]),
    ).toBe("band-3");
    expect(newBandId([])).toBe("band-1");
  });

  it("renames, retypes and removes without touching the others", () => {
    expect(renameBand(BANDS, "band-1", "Final")[0]?.name).toBe("Final");
    expect(renameBand(BANDS, "band-1", "wind")).toEqual(BANDS);
    expect(renameBand(BANDS, "band-1", "Effect")).toEqual(BANDS);
    expect(renameBand(BANDS, "band-1", "Boss")[0]?.name).toBe("Boss");
    expect(setBandType(BANDS, "band-2", "effect")[1]?.type).toBe("effect");
    expect(setBandType(BANDS, "band-2", "effect")[0]?.type).toBe("music");
    expect(removeBand(BANDS, "band-1").map((band) => band.id)).toEqual([
      "band-2",
    ]);
  });
});

describe("setBandVolume", () => {
  it("sets a default band by its type and clamps", () => {
    const out = setBandVolume(VOLUMES, BANDS, "music", 3);
    expect(out.volumes).toEqual({ music: 1, ambience: 0.5, effect: 1 });
    expect(out.bands).toEqual(BANDS);
    expect(setBandVolume(VOLUMES, BANDS, "ambience", -1).volumes.ambience).toBe(
      0,
    );
  });

  it("sets a band of the user and keeps the others", () => {
    const out = setBandVolume(VOLUMES, BANDS, "band-2", 0.9);
    expect(out.bands.map((band) => band.volume)).toEqual([0.6, 0.9]);
    expect(out.volumes).toEqual(VOLUMES);
    expect(BANDS[1]?.volume).toBe(0.25);
  });

  it("changes nothing for an unknown band", () => {
    const out = setBandVolume(VOLUMES, BANDS, "nope", 0.1);
    expect(out.volumes).toEqual(VOLUMES);
    expect(out.bands).toEqual(BANDS);
  });
});

describe("active band", () => {
  it("is an effect at the volume of the effect band without any field", () => {
    expect(activeBand(undefined, VOLUMES, BANDS)).toEqual({
      id: "effect",
      type: "effect",
      volume: 1,
    });
    expect(categoryOf({}, VOLUMES, BANDS)).toBe("effect");
  });

  it("is the default band of the sound", () => {
    expect(activeBand({ band: "music" }, VOLUMES, BANDS)).toEqual({
      id: "music",
      type: "music",
      volume: 0.8,
    });
    expect(categoryOf({ band: "ambience" }, VOLUMES, BANDS)).toBe("ambience");
    expect(bandIdOf({ band: "ambience" }, VOLUMES, BANDS)).toBe("ambience");
  });

  it("is the overwrite when it exists, whatever the default band", () => {
    const sound = { band: "music" as const, overwrite: "band-2" };
    expect(activeBand(sound, VOLUMES, BANDS)).toEqual({
      id: "band-2",
      type: "ambience",
      volume: 0.25,
    });
    expect(categoryOf(sound, VOLUMES, BANDS)).toBe("ambience");
  });

  it("falls back on the default band when the overwrite is gone", () => {
    const sound = { band: "music" as const, overwrite: "gone" };
    expect(activeBand(sound, VOLUMES, BANDS).id).toBe("music");
    expect(activeBand(sound, VOLUMES, removeBand(BANDS, "band-2")).id).toBe(
      "music",
    );
  });
});

describe("effectiveVolume", () => {
  it("multiplies the volume of the sound by the volume of its band", () => {
    expect(
      effectiveVolume(0.5, { band: "ambience" }, VOLUMES, BANDS),
    ).toBeCloseTo(0.25);
    expect(
      effectiveVolume(0.5, { overwrite: "band-1" }, VOLUMES, BANDS),
    ).toBeCloseTo(0.3);
  });

  it("clamps the volume of the sound and treats a bad one as 1", () => {
    expect(effectiveVolume(2, {}, VOLUMES, BANDS)).toBe(1);
    expect(effectiveVolume(-1, {}, VOLUMES, BANDS)).toBe(0);
    expect(effectiveVolume(Number.NaN, {}, VOLUMES, BANDS)).toBe(1);
  });

  it("follows a change of the volume of the band", () => {
    const louder = setBandVolume(VOLUMES, BANDS, "ambience", 1).volumes;
    expect(
      effectiveVolume(0.5, { band: "ambience" }, louder, BANDS),
    ).toBeCloseTo(0.5);
  });
});

describe("keepKnownBands", () => {
  it("drops an overwrite that points to a missing band and keeps the rest", () => {
    const prefs: Record<
      string,
      { band?: string; overwrite?: string; volume?: number }
    > = {
      one: { band: "music", overwrite: "band-1" },
      two: { overwrite: "gone" },
      three: { volume: 0.5 },
    };
    const kept = keepKnownBands(prefs, BANDS);
    expect(kept.one).toEqual({ band: "music", overwrite: "band-1" });
    expect(kept.two).toEqual({});
    expect("overwrite" in (kept.two ?? {})).toBe(false);
    expect(kept.three).toEqual({ volume: 0.5 });
    expect(prefs.two).toEqual({ overwrite: "gone" });
  });

  it("follows the deletion of a band", () => {
    const prefs = { one: { overwrite: "band-1" } };
    expect(keepKnownBands(prefs, removeBand(BANDS, "band-1")).one).toEqual({});
  });
});

describe("newBandId after a deletion", () => {
  it("does not give again the id of the band that was just removed", () => {
    const bands: UserBand[] = [
      { id: "band-1", name: "A", type: "effect", volume: 1 },
      { id: "band-2", name: "B", type: "effect", volume: 1 },
    ];
    expect(newBandId(removeBand(bands, "band-2"))).toBe("band-2");
    expect(newBandId([bands[1]])).toBe("band-3");
  });
});

describe("pathsInBand", () => {
  const prefs: Record<
    string,
    { band?: "music" | "ambience" | "effect"; overwrite?: string }
  > = {
    "rain.ogg": { band: "ambience" },
    "boss.ogg": { band: "music", overwrite: "band-1" },
    "hit.ogg": {},
  };
  const soundOf = (path: string) =>
    path in prefs || path.endsWith(".ogg") ? (prefs[path] ?? {}) : null;
  const paths = ["rain.ogg", "boss.ogg", "hit.ogg", "playlist/track.mp3"];

  it("keeps the sounds of the library whose active band is the one given", () => {
    expect(pathsInBand(paths, soundOf, VOLUMES, BANDS, "ambience")).toEqual([
      "rain.ogg",
    ]);
    expect(pathsInBand(paths, soundOf, VOLUMES, BANDS, "band-1")).toEqual([
      "boss.ogg",
    ]);
    expect(pathsInBand(paths, soundOf, VOLUMES, BANDS, "music")).toEqual([]);
  });

  it("leaves a sound without a band to the Effect band, and a playlist track to nobody", () => {
    expect(pathsInBand(paths, soundOf, VOLUMES, BANDS, "effect")).toEqual([
      "hit.ogg",
    ]);
  });
});
