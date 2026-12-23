import { describe, expect, it } from "vitest";
import type { UserBand } from "../util/bands";
import type { SoundTag } from "../util/soundTags";
import {
  bandUsageCount,
  deleteQuestion,
  tagUsageCount,
  validateBandName,
  validateTagName,
  volumePercent,
} from "../util/usageSettings";

const tags: SoundTag[] = [
  { id: "tag-1", name: "Forest" },
  { id: "tag-2", name: "Tavern" },
];
const bands: UserBand[] = [
  { id: "band-1", name: "Storm", type: "ambience", volume: 0.5 },
  { id: "band-2", name: "Boss", type: "music", volume: 1 },
];

describe("validateTagName", () => {
  it.each([
    ["", "Type a name."],
    ["   ", "Type a name."],
    ["x".repeat(61), "A name has 60 characters at most."],
    ["forest", "A tag named “Forest” already exists."],
    ["  TAVERN ", "A tag named “Tavern” already exists."],
  ])("refuses %j", (input, message) => {
    expect(validateTagName(tags, input)).toEqual({ ok: false, message });
  });

  it.each([
    ["Castle", "Castle"],
    ["  Castle  ", "Castle"],
    ["x".repeat(60), "x".repeat(60)],
    ["x", "x"],
  ])("accepts %j", (input, name) => {
    expect(validateTagName(tags, input)).toEqual({ ok: true, name });
  });

  it("lets a tag keep its own name, with another case", () => {
    expect(validateTagName(tags, "FOREST", "tag-1")).toEqual({
      ok: true,
      name: "FOREST",
    });
  });

  it("still refuses the name of another tag when renaming", () => {
    expect(validateTagName(tags, "tavern", "tag-1").ok).toBe(false);
  });
});

describe("validateBandName", () => {
  it.each([
    ["", "Type a name."],
    ["x".repeat(61), "A name has 60 characters at most."],
    ["music", "“Music” is the name of a default band."],
    [" AMBIENCE", "“Ambience” is the name of a default band."],
    ["Effect", "“Effect” is the name of a default band."],
    ["storm", "A band named “Storm” already exists."],
  ])("refuses %j", (input, message) => {
    expect(validateBandName(bands, input)).toEqual({ ok: false, message });
  });

  it("accepts a new name, trimmed", () => {
    expect(validateBandName(bands, " Rain ")).toEqual({
      ok: true,
      name: "Rain",
    });
  });

  it("lets a band keep its name, but not take another band's", () => {
    expect(validateBandName(bands, "STORM", "band-1").ok).toBe(true);
    expect(validateBandName(bands, "boss", "band-1").ok).toBe(false);
  });

  it("works with no band yet", () => {
    expect(validateBandName([], "Rain").ok).toBe(true);
  });
});

describe("usage counts", () => {
  const prefs = {
    a: { tags: ["tag-1", "tag-2"], overwrite: "band-1" },
    b: { tags: ["tag-1"] },
    c: { overwrite: "band-1" },
    d: {},
    e: { tags: [], overwrite: "band-2" },
  };

  it("counts the sounds that carry a tag", () => {
    expect(tagUsageCount(prefs, "tag-1")).toBe(2);
    expect(tagUsageCount(prefs, "tag-2")).toBe(1);
    expect(tagUsageCount(prefs, "tag-9")).toBe(0);
  });

  it("counts the sounds that play with a band of their own", () => {
    expect(bandUsageCount(prefs, "band-1")).toBe(2);
    expect(bandUsageCount(prefs, "band-2")).toBe(1);
    expect(bandUsageCount(prefs, "band-9")).toBe(0);
  });

  it("counts nothing in empty preferences", () => {
    expect(tagUsageCount({}, "tag-1")).toBe(0);
    expect(bandUsageCount({}, "band-1")).toBe(0);
  });

  it("does not take a default band id for an overwrite", () => {
    expect(bandUsageCount(prefs, "music")).toBe(0);
  });
});

describe("deleteQuestion", () => {
  it("says how many sounds a tag deletion touches", () => {
    expect(deleteQuestion("tag", "Forest", 0)).toBe(
      "Delete the tag “Forest”? No sound uses it.",
    );
    expect(deleteQuestion("tag", "Forest", 1)).toBe(
      "Delete the tag “Forest”? 1 sound loses it. The sounds stay in your library.",
    );
    expect(deleteQuestion("tag", "Forest", 3)).toBe(
      "Delete the tag “Forest”? 3 sounds lose it. The sounds stay in your library.",
    );
  });

  it("says where the sounds of a band go", () => {
    expect(deleteQuestion("band", "Storm", 0)).toBe(
      "Delete the band “Storm”? No sound uses it.",
    );
    expect(deleteQuestion("band", "Storm", 1)).toBe(
      "Delete the band “Storm”? 1 sound goes back to its default band.",
    );
    expect(deleteQuestion("band", "Storm", 2)).toBe(
      "Delete the band “Storm”? 2 sounds go back to their default band.",
    );
  });
});

describe("volumePercent", () => {
  it.each([
    [0, 0],
    [1, 100],
    [0.5, 50],
    [0.756, 76],
    [-1, 0],
    [2, 100],
    [Number.NaN, 0],
  ])("%s gives %s", (volume, percent) => {
    expect(volumePercent(volume)).toBe(percent);
  });
});
