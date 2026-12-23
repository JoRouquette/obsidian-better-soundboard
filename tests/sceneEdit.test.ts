import { describe, expect, it } from "vitest";
import {
  MAX_PICKER_ROWS,
  addPath,
  applyScenePaths,
  canRemovePath,
  freeSceneName,
  moveAnnouncement,
  movePath,
  pickerSounds,
  removePath,
  reorderPath,
  replacePath,
  sceneRows,
  soundFolder,
  soundName,
} from "../util/sceneEdit";

describe("addPath", () => {
  it.each([
    [["a"], "b", ["a", "b"]],
    [[], "a", ["a"]],
    [["a", "b"], "a", ["a", "b"]],
    [["a"], "", ["a"]],
  ])("%j + %j = %j", (paths, path, expected) => {
    expect(addPath(paths, path)).toEqual(expected);
  });

  it("returns a new list and leaves the first one alone", () => {
    const paths = ["a"];
    const next = addPath(paths, "a");
    expect(next).not.toBe(paths);
    expect(paths).toEqual(["a"]);
  });
});

describe("removePath and canRemovePath", () => {
  it.each([
    [["a", "b"], "a", ["b"], true],
    [["a", "b", "c"], "b", ["a", "c"], true],
    [["a"], "a", ["a"], false],
    [["a", "b"], "z", ["a", "b"], false],
    [[], "a", [], false],
  ])("%j - %j = %j (can: %s)", (paths, path, expected, can) => {
    expect(removePath(paths, path)).toEqual(expected);
    expect(canRemovePath(paths, path)).toBe(can);
  });
});

describe("reorderPath", () => {
  const four = ["a", "b", "c", "d"];
  it.each([
    [0, 2, ["b", "c", "a", "d"]],
    [3, 0, ["d", "a", "b", "c"]],
    [1, 2, ["a", "c", "b", "d"]],
    [2, 1, ["a", "c", "b", "d"]],
    [1, 1, four],
    [-1, 2, four],
    [0, 4, four],
    [4, 0, four],
    [0.5, 1, four],
    [0, 1.5, four],
  ])("from %s to %s", (from, to, expected) => {
    expect(reorderPath(four, from, to)).toEqual(expected);
  });

  it("never changes the list it is given", () => {
    const paths = ["a", "b"];
    reorderPath(paths, 0, 1);
    expect(paths).toEqual(["a", "b"]);
  });
});

describe("movePath", () => {
  const three = ["a", "b", "c"];
  it.each([
    ["b", -1, ["b", "a", "c"]],
    ["b", 1, ["a", "c", "b"]],
    ["a", -1, three],
    ["c", 1, three],
    ["a", 1, ["b", "a", "c"]],
    ["z", 1, three],
    ["a", 0, three],
  ])("%s by %s", (path, delta, expected) => {
    expect(movePath(three, path, delta)).toEqual(expected);
  });
});

describe("replacePath", () => {
  it.each([
    [["a", "b", "c"], "b", "x", ["a", "x", "c"]],
    [["a", "b", "c"], "b", "c", ["a", "c"]],
    [["a", "b", "c"], "b", "a", ["a", "c"]],
    [["a", "b"], "z", "x", ["a", "b"]],
    [["a", "b"], "a", "a", ["a", "b"]],
    [["a", "b"], "a", "", ["a", "b"]],
    [["a"], "a", "x", ["x"]],
  ])("%j: %s becomes %s", (paths, from, to, expected) => {
    expect(replacePath(paths, from, to)).toEqual(expected);
  });

  it("never leaves a scene without a sound", () => {
    expect(replacePath(["a", "b"], "a", "b").length).toBeGreaterThan(0);
  });
});

describe("soundName and soundFolder", () => {
  it.each([
    ["Sounds/Rain/storm.mp3", "storm", "Sounds/Rain"],
    ["storm.mp3", "storm", ""],
    ["a/b/.hidden", ".hidden", "a/b"],
    ["a/b/no extension", "no extension", "a/b"],
    ["a/b/many.dots.ogg", "many.dots", "a/b"],
  ])("%s", (path, name, folder) => {
    expect(soundName(path)).toBe(name);
    expect(soundFolder(path)).toBe(folder);
  });
});

describe("sceneRows", () => {
  const scene = { id: "s", name: "S", paths: ["A/one.mp3", "B/two.mp3"] };

  it("keeps the order and marks the files the library lost", () => {
    const rows = sceneRows(scene, (p) => p === "A/one.mp3", true);
    expect(rows).toEqual([
      { path: "A/one.mp3", name: "one", folder: "A", missing: false },
      { path: "B/two.mp3", name: "two", folder: "B", missing: true },
    ]);
  });

  it("calls nothing missing while the library is not loaded", () => {
    const rows = sceneRows(scene, () => false, false);
    expect(rows.map((row) => row.missing)).toEqual([false, false]);
  });

  it("SC2: a missing path stays in the data and in the rows", () => {
    const rows = sceneRows(scene, () => false, true);
    expect(rows.map((row) => row.path)).toEqual(scene.paths);
    expect(scene.paths).toEqual(["A/one.mp3", "B/two.mp3"]);
  });
});

describe("moveAnnouncement", () => {
  it("counts from one", () => {
    expect(moveAnnouncement("Rain", 0, 3)).toBe(
      "Rain moved to position 1 of 3",
    );
    expect(moveAnnouncement("Rain", 2, 3)).toBe(
      "Rain moved to position 3 of 3",
    );
  });
});

describe("pickerSounds", () => {
  const files = [
    { path: "Rain/storm.mp3" },
    { path: "Rain/drizzle.mp3" },
    { path: "Forest/birds.mp3" },
    { path: "Forest/Storm Crow.mp3" },
  ];

  it("lists every sound by name when the search is empty", () => {
    const { items, total } = pickerSounds(files, "", []);
    expect(items.map((f) => f.path)).toEqual([
      "Forest/birds.mp3",
      "Rain/drizzle.mp3",
      "Rain/storm.mp3",
      "Forest/Storm Crow.mp3",
    ]);
    expect(total).toBe(4);
  });

  it("needs every word, in the name or the folder, whatever the case", () => {
    expect(pickerSounds(files, "STORM", []).items).toHaveLength(2);
    expect(
      pickerSounds(files, "rain storm", []).items.map((f) => f.path),
    ).toEqual(["Rain/storm.mp3"]);
    expect(pickerSounds(files, "  forest   crow ", []).items).toHaveLength(1);
    expect(pickerSounds(files, "nothing", []).items).toEqual([]);
  });

  it("leaves out the sounds the scene already holds", () => {
    const { items, total } = pickerSounds(files, "", ["Rain/storm.mp3"]);
    expect(items.map((f) => f.path)).not.toContain("Rain/storm.mp3");
    expect(total).toBe(3);
  });

  it("caps the rows and still counts them all", () => {
    const many = Array.from({ length: MAX_PICKER_ROWS + 25 }, (_, i) => ({
      path: `F/s${String(i).padStart(3, "0")}.mp3`,
    }));
    const { items, total } = pickerSounds(many, "", []);
    expect(items).toHaveLength(MAX_PICKER_ROWS);
    expect(total).toBe(MAX_PICKER_ROWS + 25);
    expect(pickerSounds(many, "", [], 3).items).toHaveLength(3);
    expect(pickerSounds(many, "", [], -5).items).toEqual([]);
  });
});

describe("applyScenePaths", () => {
  const rain = { id: "s1", name: "Rain", paths: ["a", "b"] };
  const wind = { id: "s2", name: "Wind", paths: ["c"] };
  const scenes = [rain, wind];

  it("SC3: gives the scene its new sounds and keeps its id, name and place", () => {
    const next = applyScenePaths(scenes, "s1", ["b", "a", "d"]);
    expect(next).toEqual([
      { id: "s1", name: "Rain", paths: ["b", "a", "d"] },
      wind,
    ]);
    expect(rain.paths).toEqual(["a", "b"]);
  });

  it("drops duplicates and empty paths", () => {
    const next = applyScenePaths(scenes, "s2", ["c", "", "x", "c"]);
    expect(next?.[1]?.paths).toEqual(["c", "x"]);
  });

  it("refuses an unknown scene and a list without sound", () => {
    expect(applyScenePaths(scenes, "nope", ["a"])).toBeNull();
    expect(applyScenePaths(scenes, "s1", [])).toBeNull();
    expect(applyScenePaths(scenes, "s1", [""])).toBeNull();
  });

  it("gives back the same array when nothing changes", () => {
    expect(applyScenePaths(scenes, "s1", ["a", "b"])).toBe(scenes);
    expect(applyScenePaths(scenes, "s1", ["b", "a"])).not.toBe(scenes);
    expect(applyScenePaths(scenes, "s1", ["a"])).not.toBe(scenes);
  });
});

describe("pickerSounds order", () => {
  it("puts two sounds of the same name in folder order", () => {
    const files = [{ path: "Z/storm.mp3" }, { path: "A/storm.mp3" }];
    expect(pickerSounds(files, "", []).items.map((f) => f.path)).toEqual([
      "A/storm.mp3",
      "Z/storm.mp3",
    ]);
  });
});

describe("freeSceneName", () => {
  const scene = (name: string) => ({ id: name, name, paths: ["a"] });
  it.each([
    [[], "Scene 1"],
    [["Scene 1"], "Scene 2"],
    [["Scene 2"], "Scene 1"],
    [["Scene 1", "Scene 2", "Scene 4"], "Scene 3"],
    [["Rain"], "Scene 1"],
  ])("%j gives %s", (names, expected) => {
    expect(freeSceneName(names.map(scene))).toBe(expected);
  });
});
