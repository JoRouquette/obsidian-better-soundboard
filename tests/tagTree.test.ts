import { describe, expect, it } from "vitest";
import {
  addTag,
  moveTag,
  orderTags,
  parentChoices,
  removeTag,
  renameTag,
  sanitizeTags,
  tagNamesOf,
  tagPath,
  withAncestorIds,
  type SoundTag,
} from "../util/soundTags";

const TREE: SoundTag[] = [
  { id: "wolf", name: "Wolf", parentId: "beast" },
  { id: "creature", name: "Creatures" },
  { id: "beast", name: "Beasts", parentId: "creature" },
  { id: "rain", name: "Rain" },
];

describe("tag tree", () => {
  it("lists parents before their children, with the level", () => {
    expect(orderTags(TREE).map((e) => [e.tag.id, e.depth])).toEqual([
      ["creature", 0],
      ["beast", 1],
      ["wolf", 2],
      ["rain", 0],
    ]);
    expect(tagPath(TREE, "wolf")).toBe("Creatures › Beasts › Wolf");
  });

  it("counts a sound under a tag for the tags above it", () => {
    expect(withAncestorIds(TREE, ["wolf"]).sort()).toEqual([
      "beast",
      "creature",
      "wolf",
    ]);
    expect(tagNamesOf(["wolf"], TREE)).toContain("Creatures");
  });

  it("refuses a fourth level, a loop and an unknown parent", () => {
    expect(addTag(TREE, "Pup", "wolf")).toEqual(TREE);
    expect(addTag(TREE, "Pup", "ghost")).toEqual(TREE);
    expect(moveTag(TREE, "creature", "wolf")).toEqual(TREE);
    expect(moveTag(TREE, "beast", "beast")).toEqual(TREE);
    expect(parentChoices(TREE, "beast").map((t) => t.id)).toEqual([
      "creature",
      "rain",
    ]);
  });

  it("adds, moves and renames inside the tree", () => {
    expect(addTag(TREE, "Bear", "beast").at(-1)?.parentId).toBe("beast");
    const top = moveTag(TREE, "beast", undefined);
    expect(tagPath(top, "wolf")).toBe("Beasts › Wolf");
    expect(renameTag(TREE, "wolf", "Grey wolf")[0].parentId).toBe("beast");
  });

  it("moves the children up when their parent is removed", () => {
    expect(tagPath(removeTag(TREE, "beast"), "wolf")).toBe("Creatures › Wolf");
    expect(removeTag(TREE, "creature")[1]).toEqual({
      id: "beast",
      name: "Beasts",
    });
  });

  it("repairs a saved file with a bad parent", () => {
    expect(sanitizeTags(TREE)).toEqual(TREE);
    const bad = sanitizeTags([
      { id: "a", name: "A", parentId: "b" },
      { id: "b", name: "B", parentId: "a" },
      { id: "c", name: "C", parentId: "ghost" },
    ]);
    expect(bad[0].parentId).toBeUndefined();
    expect(bad[2].parentId).toBeUndefined();
    const deep = sanitizeTags([
      ...TREE,
      { id: "pup", name: "Pup", parentId: "wolf" },
    ]);
    expect(deep.at(-1)?.parentId).toBeUndefined();
  });
});
