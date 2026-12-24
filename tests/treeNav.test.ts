import { describe, expect, it } from "vitest";
import { focusTarget, navigate, type NavRow } from "../util/treeNav";

const rows: NavRow[] = [
  { path: "Music", kind: "folder", parent: null, open: true },
  { path: "Music/Boss", kind: "folder", parent: "Music", open: false },
  { path: "Music/a.mp3", kind: "file", parent: "Music", open: false },
  { path: "Ambience", kind: "folder", parent: null, open: false },
];

describe("navigate", () => {
  it.each([
    ["Music", "ArrowDown", { type: "focus", path: "Music/Boss" }],
    ["Music/Boss", "ArrowDown", { type: "focus", path: "Music/a.mp3" }],
    ["Ambience", "ArrowDown", null],
    ["Music/Boss", "ArrowUp", { type: "focus", path: "Music" }],
    ["Music", "ArrowUp", null],
    ["Music/a.mp3", "Home", { type: "focus", path: "Music" }],
    ["Music", "Home", null],
    ["Music", "End", { type: "focus", path: "Ambience" }],
    ["Ambience", "End", null],
  ])("%s with %s", (current, key, expected) => {
    expect(navigate(rows, current, key)).toEqual(expected);
  });

  it.each([
    // a closed folder opens
    ["Music/Boss", "ArrowRight", { type: "open", path: "Music/Boss" }],
    ["Ambience", "ArrowRight", { type: "open", path: "Ambience" }],
    // an open folder moves to its first child
    ["Music", "ArrowRight", { type: "focus", path: "Music/Boss" }],
    // a sound does nothing
    ["Music/a.mp3", "ArrowRight", null],
    // an open folder closes
    ["Music", "ArrowLeft", { type: "close", path: "Music" }],
    // a closed folder or a sound goes to its parent
    ["Music/Boss", "ArrowLeft", { type: "focus", path: "Music" }],
    ["Music/a.mp3", "ArrowLeft", { type: "focus", path: "Music" }],
    // a top folder that is closed has no parent
    ["Ambience", "ArrowLeft", null],
  ])("%s with %s", (current, key, expected) => {
    expect(navigate(rows, current, key)).toEqual(expected);
  });

  it.each([
    // a folder keeps toggling
    ["Music", "Enter", { type: "toggle", path: "Music" }],
    ["Ambience", "Enter", { type: "toggle", path: "Ambience" }],
    // a sound is previewed
    ["Music/a.mp3", "Enter", { type: "preview", path: "Music/a.mp3" }],
    // Space stays free, on a folder as on a sound
    ["Music/a.mp3", " ", null],
  ])("%s with %j", (current, key, expected) => {
    expect(navigate(rows, current, key)).toEqual(expected);
  });

  it.each(["Tab", " ", "a", "PageDown", "arrowdown", "", "Escape", "F2"])(
    "ignores %j",
    (key) => {
      expect(navigate(rows, "Music", key)).toBeNull();
    },
  );

  it("an open folder without a visible child does not move on ArrowRight", () => {
    const lone: NavRow[] = [
      { path: "Empty", kind: "folder", parent: null, open: true },
    ];
    expect(navigate(lone, "Empty", "ArrowRight")).toBeNull();
  });

  it("ArrowLeft on a sound whose parent is not listed does nothing", () => {
    const orphan: NavRow[] = [
      { path: "x.mp3", kind: "file", parent: "Gone", open: false },
    ];
    expect(navigate(orphan, "x.mp3", "ArrowLeft")).toBeNull();
  });

  it("with no known current row, movement keys reach the first or last row", () => {
    expect(navigate(rows, undefined, "ArrowDown")).toEqual({
      type: "focus",
      path: "Music",
    });
    expect(navigate(rows, "Gone", "ArrowUp")).toEqual({
      type: "focus",
      path: "Music",
    });
    expect(navigate(rows, undefined, "Home")).toEqual({
      type: "focus",
      path: "Music",
    });
    expect(navigate(rows, undefined, "End")).toEqual({
      type: "focus",
      path: "Ambience",
    });
    expect(navigate(rows, undefined, "ArrowRight")).toBeNull();
    expect(navigate(rows, undefined, "Enter")).toBeNull();
    expect(navigate(rows, undefined, " ")).toBeNull();
  });

  it("gives nothing when there are no rows", () => {
    for (const key of [
      "ArrowDown",
      "ArrowUp",
      "Home",
      "End",
      "Enter",
      "ArrowRight",
      "ArrowLeft",
    ]) {
      expect(navigate([], undefined, key)).toBeNull();
    }
  });
});

describe("focusTarget", () => {
  it("keeps the selected row when it is listed", () => {
    expect(focusTarget(rows, "Music/a.mp3")).toBe("Music/a.mp3");
  });

  it("falls back to the first row", () => {
    expect(focusTarget(rows, "Gone")).toBe("Music");
    expect(focusTarget(rows, undefined)).toBe("Music");
  });

  it("is undefined without rows", () => {
    expect(focusTarget([], "Music")).toBeUndefined();
  });
});
