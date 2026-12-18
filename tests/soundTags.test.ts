import { describe, expect, it } from "vitest";
import {
  addTag,
  ambiencesToLeave,
  ambiencesToReplace,
  categoryOf,
  cleanSoundTagIds,
  effectiveVolume,
  keepKnownTags,
  makePrincipalId,
  newTagId,
  principalTag,
  removeTag,
  renameTag,
  sanitizeTags,
  setTagType,
  setTagVolume,
  tagNamesOf,
  tagVolumeOf,
  toggleTagId,
  type SoundTag,
} from "../util/soundTags";

const TAGS: SoundTag[] = [
  { id: "a", name: "Rain", type: "ambience", volume: 0.5 },
  { id: "b", name: "Battle", type: "music", volume: 0.8 },
  { id: "c", name: "Door", type: "effect", volume: 1 },
];

describe("sanitizeTags", () => {
  it("returns an empty list for anything that is not a list", () => {
    for (const raw of [null, undefined, {}, "x", 4]) expect(sanitizeTags(raw)).toEqual([]);
  });

  it("drops invalid items, duplicate ids and duplicate names", () => {
    const tags = sanitizeTags([
      { id: "a", name: "Rain", type: "ambience", volume: 0.5 },
      { id: "a", name: "Other", type: "music", volume: 1 },
      { id: "b", name: "rain", type: "music", volume: 1 },
      { id: "", name: "No id" },
      { id: "c", name: "   " },
      "junk",
      null,
    ]);
    expect(tags).toEqual([{ id: "a", name: "Rain", type: "ambience", volume: 0.5 }]);
  });

  it("falls back on a bad type and a bad volume", () => {
    const [tag] = sanitizeTags([{ id: "a", name: "X", type: "loud", volume: "high" }]);
    expect(tag).toEqual({ id: "a", name: "X", type: "effect", volume: 1 });
    expect(sanitizeTags([{ id: "a", name: "X", volume: 9 }])[0]?.volume).toBe(1);
    expect(sanitizeTags([{ id: "a", name: "X", volume: -3 }])[0]?.volume).toBe(0);
  });

  it("trims names and caps their length", () => {
    const [tag] = sanitizeTags([{ id: "a", name: `  ${"n".repeat(100)}  ` }]);
    expect(tag?.name).toHaveLength(60);
  });
});

describe("tag list edits", () => {
  it("adds a tag with a fresh id and rejects empty or duplicate names", () => {
    const added = addTag(TAGS, " Wind ", "ambience");
    expect(added).toHaveLength(4);
    expect(added[3]).toMatchObject({ name: "Wind", type: "ambience", volume: 1 });
    expect(new Set(added.map((tag) => tag.id)).size).toBe(4);
    expect(addTag(TAGS, "  ")).toEqual(TAGS);
    expect(addTag(TAGS, "RAIN")).toEqual(TAGS);
  });

  it("picks an id that is not in use", () => {
    expect(newTagId([{ id: "tag-2", name: "x", type: "effect", volume: 1 }])).toBe("tag-3");
    expect(newTagId([])).toBe("tag-1");
  });

  it("renames, retypes and sets the volume without touching the others", () => {
    expect(renameTag(TAGS, "a", "Storm")[0]?.name).toBe("Storm");
    expect(renameTag(TAGS, "a", "battle")).toEqual(TAGS);
    expect(renameTag(TAGS, "a", "Rain")[0]?.name).toBe("Rain");
    expect(setTagType(TAGS, "c", "music")[2]?.type).toBe("music");
    expect(setTagVolume(TAGS, "b", 3)[1]?.volume).toBe(1);
    expect(setTagVolume(TAGS, "b", Number.NaN)[1]?.volume).toBe(1);
    expect(setTagVolume(TAGS, "b", 0.2)[0]?.volume).toBe(0.5);
  });

  it("removes a tag", () => {
    expect(removeTag(TAGS, "b").map((tag) => tag.id)).toEqual(["a", "c"]);
  });
});
describe("tags of a sound", () => {
  it("keeps known ids once each, in order", () => {
    expect(cleanSoundTagIds(["b", "x", "a", "b"], TAGS)).toEqual(["b", "a"]);
    expect(cleanSoundTagIds("a", TAGS)).toEqual([]);
    expect(cleanSoundTagIds([1, null, "c"], TAGS)).toEqual(["c"]);
  });

  it("uses the first tag that exists as the main tag", () => {
    expect(principalTag(["x", "b", "a"], TAGS)?.id).toBe("b");
    expect(principalTag([], TAGS)).toBeUndefined();
    expect(principalTag(undefined, TAGS)).toBeUndefined();
  });

  it("behaves as an effect at volume 1 without a tag", () => {
    expect(categoryOf(undefined, TAGS)).toBe("effect");
    expect(categoryOf(["x"], TAGS)).toBe("effect");
    expect(tagVolumeOf(undefined, TAGS)).toBe(1);
  });

  it("takes behaviour and volume from the main tag", () => {
    expect(categoryOf(["a", "b"], TAGS)).toBe("ambience");
    expect(categoryOf(["b", "a"], TAGS)).toBe("music");
    expect(effectiveVolume(0.5, ["a"], TAGS)).toBeCloseTo(0.25);
    expect(effectiveVolume(2, ["c"], TAGS)).toBe(1);
    expect(effectiveVolume(Number.NaN, [], TAGS)).toBe(1);
  });

  it("toggles a tag and moves one to the front", () => {
    expect(toggleTagId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleTagId(["a", "b"], "a")).toEqual(["b"]);
    expect(makePrincipalId(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
    expect(makePrincipalId(["a"], "b")).toEqual(["b", "a"]);
  });
});

describe("keepKnownTags", () => {
  it("drops unknown ids and the field of a sound left without tags", () => {
    const prefs: Record<string, { volume?: number; loop?: boolean; tags?: string[] }> = {
      one: { volume: 0.4, tags: ["a", "gone"] },
      two: { loop: true, tags: ["gone"] },
      three: { volume: 1 },
    };
    const kept = keepKnownTags(prefs, TAGS);
    expect(kept.one).toEqual({ volume: 0.4, tags: ["a"] });
    expect(kept.two).toEqual({ loop: true });
    expect("tags" in (kept.two ?? {})).toBe(false);
    expect(kept.three).toEqual({ volume: 1 });
    expect(prefs.one?.tags).toEqual(["a", "gone"]);
  });

  it("follows the deletion of a tag", () => {
    const prefs = { one: { tags: ["a", "b"] } };
    expect(keepKnownTags(prefs, removeTag(TAGS, "a")).one).toEqual({ tags: ["b"] });
  });
});

describe("ambiencesToReplace", () => {
  const category = (path: string) => {
    if (path.startsWith("amb")) return "ambience" as const;
    if (path.startsWith("mus")) return "music" as const;
    return "effect" as const;
  };
  const dock = [
    { path: "amb1", state: "playing" },
    { path: "amb2", state: "paused" },
    { path: "amb3", state: "stopped" },
    { path: "mus1", state: "playing" },
    { path: "fx1", state: "playing" },
  ];

  it("stops the other ambiences that play or are paused", () => {
    expect(ambiencesToReplace(dock, "amb5", category)).toEqual(["amb1", "amb2"]);
  });

  it("does not stop the ambience that is restarted", () => {
    expect(ambiencesToReplace(dock, "amb1", category)).toEqual(["amb2"]);
  });

  it("replaces nothing when the started sound is music or an effect", () => {
    expect(ambiencesToReplace(dock, "mus2", category)).toEqual([]);
    expect(ambiencesToReplace(dock, "fx2", category)).toEqual([]);
  });
});

describe("ambiencesToLeave", () => {
  const category = (path: string) => {
    if (path.startsWith("amb")) return "ambience" as const;
    if (path.startsWith("mus")) return "music" as const;
    return "effect" as const;
  };
  const running = [
    { path: "amb1", state: "playing" },
    { path: "amb2", state: "paused" },
    { path: "amb3", state: "stopped" },
    { path: "mus1", state: "playing" },
  ];

  it("stops the running ambiences that the scene does not hold", () => {
    expect(ambiencesToLeave(running, ["amb9", "fx1"], category)).toEqual(["amb1", "amb2"]);
  });

  it("keeps the ambiences that belong to the scene", () => {
    expect(ambiencesToLeave(running, ["amb1", "amb9"], category)).toEqual(["amb2"]);
  });

  it("leaves every ambience alone when the scene has none", () => {
    expect(ambiencesToLeave(running, ["mus2", "fx1"], category)).toEqual([]);
  });
});

describe("tagNamesOf", () => {
  it("joins the names of the tags of a sound", () => {
    expect(tagNamesOf(["b", "a"], TAGS)).toBe("Battle Rain");
  });

  it("skips unknown ids and copes with no ids", () => {
    expect(tagNamesOf(["zzz", "c"], TAGS)).toBe("Door");
    expect(tagNamesOf(undefined, TAGS)).toBe("");
    expect(tagNamesOf([], TAGS)).toBe("");
  });
});
