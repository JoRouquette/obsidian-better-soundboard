import { describe, expect, it } from "vitest";
import {
  buildTree,
  filterTree,
  folderPaths,
  sortFiles,
  type TreeFile,
  type TreeSource,
} from "../util/libraryTree";

function f(path: string): TreeFile {
  return { path, name: path.split("/").pop() ?? path };
}

const source: TreeSource = {
  topFolders: ["Sounds/Battle", "Sounds/Tavern"],
  byFolder: {
    "Sounds/Battle": {
      files: [f("Sounds/Battle/sword.mp3"), f("Sounds/Battle/Arrow.mp3")],
      playlists: [
        {
          path: "Sounds/Battle/Dragons",
          name: "Dragons",
          kind: "folder",
          tracks: [f("Sounds/Battle/Dragons/roar.mp3")],
        },
        {
          path: "Sounds/Battle/list.json",
          name: "list",
          kind: "json",
          tracks: [f("Sounds/Battle/Arrow.mp3")],
        },
      ],
    },
    "Sounds/Tavern": { files: [f("Sounds/Tavern/10.mp3"), f("Sounds/Tavern/2.mp3")], playlists: [] },
  },
};

describe("libraryTree", () => {
  it("sorts by file name, numbers as numbers, in both directions", () => {
    const files = [f("a/10.mp3"), f("a/2.mp3"), f("a/B.mp3")];
    expect(sortFiles(files, "asc").map((x) => x.name)).toEqual(["2.mp3", "10.mp3", "B.mp3"]);
    expect(sortFiles(files, "desc").map((x) => x.name)).toEqual(["B.mp3", "10.mp3", "2.mp3"]);
  });

  it("builds one node per top folder with nested folders and no JSON playlist", () => {
    const tree = buildTree(source, "asc");
    expect(tree.map((n) => n.name)).toEqual(["Battle", "Tavern"]);
    expect(tree[0].files.map((x) => x.name)).toEqual(["Arrow.mp3", "sword.mp3"]);
    expect(tree[0].children.map((n) => n.name)).toEqual(["Dragons"]);
    expect(tree[1].files.map((x) => x.name)).toEqual(["2.mp3", "10.mp3"]);
  });

  it("tolerates a top folder without content", () => {
    const tree = buildTree({ topFolders: ["X"], byFolder: {} }, "asc");
    expect(tree).toEqual([{ path: "X", name: "X", files: [], children: [] }]);
  });

  it("returns the whole tree for an empty or blank query", () => {
    const tree = buildTree(source, "asc");
    expect(filterTree(tree, "")).toEqual(tree);
    expect(filterTree(tree, "   ")).toEqual(tree);
  });

  it("shows only the matching sounds, ignoring case", () => {
    const result = filterTree(buildTree(source, "asc"), "SWORD");
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Battle");
    expect(result[0].files.map((x) => x.name)).toEqual(["sword.mp3"]);
    expect(result[0].children).toEqual([]);
  });

  it("shows a whole folder when only its name matches", () => {
    const result = filterTree(buildTree(source, "asc"), "tavern");
    expect(result).toHaveLength(1);
    expect(result[0].files.map((x) => x.name)).toEqual(["2.mp3", "10.mp3"]);
  });

  it("puts sounds before the folder name when both match", () => {
    const tree = buildTree(
      {
        topFolders: ["Battle"],
        byFolder: { Battle: { files: [f("Battle/battle-cry.mp3"), f("Battle/horn.mp3")], playlists: [] } },
      },
      "asc",
    );
    const result = filterTree(tree, "battle");
    expect(result[0].files.map((x) => x.name)).toEqual(["battle-cry.mp3"]);
  });

  it("keeps a parent folder that holds a matching nested sound", () => {
    const result = filterTree(buildTree(source, "asc"), "roar");
    expect(result[0].files).toEqual([]);
    expect(result[0].children[0].files.map((x) => x.name)).toEqual(["roar.mp3"]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterTree(buildTree(source, "asc"), "zzz")).toEqual([]);
  });

  it("lists every folder path, nested ones included", () => {
    expect(folderPaths(buildTree(source, "asc"))).toEqual([
      "Sounds/Battle",
      "Sounds/Battle/Dragons",
      "Sounds/Tavern",
    ]);
  });
});
