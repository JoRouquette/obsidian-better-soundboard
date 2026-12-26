import { describe, expect, it } from "vitest";
import { DEFAULT_TAG_LISTS } from "../i18n/defaultTagLists";
import {
  addDefaultList,
  listName,
  removeDefaultList,
  switchDefaultList,
} from "../util/defaultTagLists";
import {
  MAX_TAG_DEPTH,
  foldTags,
  moveTag,
  removeTag,
  sanitizeTags,
  tagPath,
  unfoldTo,
  type SoundTag,
} from "../util/soundTags";

const byName = (tags: SoundTag[], name: string) =>
  tags.find((tag) => tag.name === name) as SoundTag;

describe("default tag lists", () => {
  it.each(["fr", "en"] as const)("has unique names in %s", (locale) => {
    const names = DEFAULT_TAG_LISTS.flatMap((list) => [
      list.name,
      ...list.categories.flatMap((c) => [c.name, ...c.tags]),
    ]).map((entry) => listName(entry, locale).toLowerCase());
    expect(names).not.toContain("undefined");
    expect(new Set(names).size).toBe(names.length);
  });

  it("creates the tree of a list, marked, in the language asked", () => {
    const tags = addDefaultList([], "nature", "fr");
    expect(tagPath(tags, byName(tags, "Pluie").id)).toBe(
      "Nature et météo › Météo › Pluie",
    );
    expect(tags.every((tag) => tag.list === "nature")).toBe(true);
    const english = addDefaultList([], "nature", "en");
    expect(english).toHaveLength(tags.length);
    expect(byName(english, "Rain")).toBeDefined();
  });

  it("adds nothing the second time, even in the other language", () => {
    const tags = addDefaultList([], "places", "fr");
    expect(addDefaultList(tags, "places", "en")).toEqual(tags);
  });

  it("leaves an existing tag where it is and does not mark it", () => {
    const mine: SoundTag[] = [{ id: "mine", name: "pluie" }];
    const tags = addDefaultList(mine, "nature", "fr");
    expect(tags.filter((t) => t.name.toLowerCase() === "pluie")).toEqual(mine);
  });

  it("puts the sub-tags of an existing tag higher when no level is left", () => {
    const mine: SoundTag[] = [
      { id: "a", name: "A" },
      { id: "b", name: "B", parentId: "a" },
      { id: "c", name: "Météo", parentId: "b" },
    ];
    const tags = addDefaultList(mine, "nature", "fr");
    expect(tagPath(tags, byName(tags, "Pluie").id)).toBe("A › B › Pluie");
    for (const tag of tags)
      expect(tagPath(tags, tag.id).split(" › ").length).toBeLessThanOrEqual(
        MAX_TAG_DEPTH,
      );
  });

  it("puts the sub-tags of an existing tag under it", () => {
    const mine: SoundTag[] = [{ id: "mine", name: "Météo" }];
    const tags = addDefaultList(mine, "nature", "fr");
    expect(tagPath(tags, byName(tags, "Pluie").id)).toBe("Météo › Pluie");
    expect(tags.filter((tag) => tag.name === "Météo")).toEqual(mine);
  });

  it("keeps the tags the saved sounds carry when a list is turned off", () => {
    const tags = switchDefaultList([], "nature", true, "fr", {});
    const rain = byName(tags, "Pluie").id;
    const prefs = { "gone/from/the/library.mp3": { tags: [rain] } };
    const left = switchDefaultList(tags, "nature", false, "fr", prefs);
    expect(left.map((tag) => tag.id)).toContain(rain);
    expect(left).toHaveLength(3);
  });

  it("removes what it created when nothing uses it", () => {
    const mine: SoundTag[] = [{ id: "mine", name: "Pluie" }];
    const tags = addDefaultList(mine, "nature", "fr");
    expect(removeDefaultList(tags, "nature", new Set())).toEqual(mine);
  });

  it("keeps a tag that a sound carries, with the branch above it", () => {
    const tags = addDefaultList([], "nature", "fr");
    const rain = byName(tags, "Pluie").id;
    const left = removeDefaultList(tags, "nature", new Set([rain]));
    expect(left.map((tag) => tag.name)).toEqual([
      "Nature et météo",
      "Météo",
      "Pluie",
    ]);
  });

  it("keeps a branch that holds a tag of the user", () => {
    const tags = addDefaultList([], "nature", "fr");
    const mine = {
      id: "mine",
      name: "Bruine",
      parentId: byName(tags, "Météo").id,
    };
    const left = removeDefaultList([...tags, mine], "nature", new Set());
    expect(left.map((tag) => tag.name)).toEqual([
      "Nature et météo",
      "Météo",
      "Bruine",
    ]);
  });

  it("keeps the mark through a reload, a move and a removal", () => {
    let tags = sanitizeTags(addDefaultList([], "nature", "fr"));
    expect(byName(tags, "Pluie").list).toBe("nature");
    tags = moveTag(tags, byName(tags, "Pluie").id, undefined);
    tags = removeTag(tags, byName(tags, "Eau").id);
    expect(byName(tags, "Pluie").list).toBe("nature");
    expect(byName(tags, "Mer").list).toBe("nature");
  });
});

describe("folded tag tree", () => {
  const TREE: SoundTag[] = [
    { id: "creature", name: "Creatures" },
    { id: "beast", name: "Beasts", parentId: "creature" },
    { id: "wolf", name: "Wolf", parentId: "beast" },
    { id: "rain", name: "Rain" },
  ];
  const ids = (rows: ReturnType<typeof foldTags>) => rows.map((r) => r.tag.id);

  it("starts closed", () => {
    expect(ids(foldTags(TREE, new Map()))).toEqual(["creature", "rain"]);
  });

  it("opens the branches above a checked tag", () => {
    expect(ids(foldTags(TREE, new Map(), ["wolf"]))).toEqual([
      "creature",
      "beast",
      "wolf",
      "rain",
    ]);
    expect(ids(foldTags(TREE, new Map(), ["beast"]))).toEqual([
      "creature",
      "beast",
      "rain",
    ]);
  });

  it("lets the user close a branch with a checked tag", () => {
    const chosen = new Map([["creature", false]]);
    expect(ids(foldTags(TREE, chosen, ["wolf"]))).toEqual(["creature", "rain"]);
  });

  it("opens a tag and what is above it", () => {
    const chosen = new Map<string, boolean>();
    unfoldTo(TREE, chosen, "beast");
    expect(ids(foldTags(TREE, chosen))).toContain("wolf");
  });
});
