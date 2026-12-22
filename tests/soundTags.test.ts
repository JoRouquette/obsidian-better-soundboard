import { describe, expect, it } from "vitest";
import {
  addTag,
  ambiencesToLeave,
  ambiencesToReplace,
  cleanSoundTagIds,
  isTagType,
  keepKnownTags,
  newTagId,
  removeTag,
  renameTag,
  sanitizeTags,
  tagNamesOf,
  toggleTagId,
  type SoundTag,
} from "../util/soundTags";

const TAGS: SoundTag[] = [
  { id: "a", name: "Rain" },
  { id: "b", name: "Battle" },
  { id: "c", name: "Door" },
];

describe("sanitizeTags", () => {
  it("returns an empty list for anything that is not a list", () => {
    for (const raw of [null, undefined, {}, "x", 4])
      expect(sanitizeTags(raw)).toEqual([]);
  });

  it("drops invalid items, duplicate ids and duplicate names", () => {
    const tags = sanitizeTags([
      { id: "a", name: "Rain" },
      { id: "a", name: "Other" },
      { id: "b", name: "rain" },
      { id: "", name: "No id" },
      { id: "c", name: "   " },
      "junk",
      null,
    ]);
    expect(tags).toEqual([{ id: "a", name: "Rain" }]);
  });

  it("ignores the type and the volume that schema 2 saved", () => {
    expect(
      sanitizeTags([{ id: "a", name: "X", type: "music", volume: 0.3 }]),
    ).toEqual([{ id: "a", name: "X" }]);
  });

  it("trims names and caps their length", () => {
    const [tag] = sanitizeTags([{ id: "a", name: `  ${"n".repeat(100)}  ` }]);
    expect(tag?.name).toHaveLength(60);
  });
});

describe("tag list edits", () => {
  it("adds a tag with a fresh id and rejects empty or duplicate names", () => {
    const added = addTag(TAGS, " Wind ");
    expect(added).toHaveLength(4);
    expect(added[3]).toEqual({ id: "tag-4", name: "Wind" });
    expect(new Set(added.map((tag) => tag.id)).size).toBe(4);
    expect(addTag(TAGS, "  ")).toEqual(TAGS);
    expect(addTag(TAGS, "RAIN")).toEqual(TAGS);
  });

  it("picks an id that is not in use", () => {
    expect(newTagId([{ id: "tag-2", name: "x" }])).toBe("tag-3");
    expect(newTagId([])).toBe("tag-1");
  });

  it("renames without touching the others", () => {
    expect(renameTag(TAGS, "a", "Storm")[0]?.name).toBe("Storm");
    expect(renameTag(TAGS, "a", "battle")).toEqual(TAGS);
    expect(renameTag(TAGS, "a", "Rain")[0]?.name).toBe("Rain");
    expect(renameTag(TAGS, "a", "  ")).toEqual(TAGS);
  });

  it("removes a tag", () => {
    expect(removeTag(TAGS, "b").map((tag) => tag.id)).toEqual(["a", "c"]);
  });
});

describe("isTagType", () => {
  it("accepts the three behaviour types only", () => {
    for (const type of ["ambience", "music", "effect"])
      expect(isTagType(type)).toBe(true);
    for (const type of ["loud", "", 3, null, undefined])
      expect(isTagType(type)).toBe(false);
  });
});

describe("tags of a sound", () => {
  it("keeps known ids once each, in order", () => {
    expect(cleanSoundTagIds(["b", "x", "a", "b"], TAGS)).toEqual(["b", "a"]);
    expect(cleanSoundTagIds("a", TAGS)).toEqual([]);
    expect(cleanSoundTagIds([1, null, "c"], TAGS)).toEqual(["c"]);
  });

  it("toggles a tag at the end", () => {
    expect(toggleTagId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleTagId(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("keepKnownTags", () => {
  it("drops unknown ids and the field of a sound left without tags", () => {
    const prefs: Record<
      string,
      { volume?: number; loop?: boolean; tags?: string[] }
    > = {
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
    expect(keepKnownTags(prefs, removeTag(TAGS, "a")).one).toEqual({
      tags: ["b"],
    });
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
    expect(ambiencesToReplace(dock, "amb5", category)).toEqual([
      "amb1",
      "amb2",
    ]);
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
    expect(ambiencesToLeave(running, ["amb9", "fx1"], category)).toEqual([
      "amb1",
      "amb2",
    ]);
  });

  it("keeps the ambiences that belong to the scene", () => {
    expect(ambiencesToLeave(running, ["amb1", "amb9"], category)).toEqual([
      "amb2",
    ]);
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
