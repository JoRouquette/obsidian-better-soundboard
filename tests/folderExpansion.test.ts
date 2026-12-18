import { describe, expect, it } from "vitest";
import {
  isExpanded,
  parseExpanded,
  pruneExpanded,
  serializeExpanded,
  setFolderOpen,
  toggleFolder,
} from "../util/folderExpansion";

describe("folderExpansion", () => {
  it("starts collapsed and toggles a folder open then closed", () => {
    expect(isExpanded([], "A")).toBe(false);
    const open = toggleFolder([], "A");
    expect(open).toEqual(["A"]);
    expect(isExpanded(open, "A")).toBe(true);
    expect(toggleFolder(open, "A")).toEqual([]);
  });

  it("applies the state reported by a details element without duplicates", () => {
    expect(setFolderOpen([], "A", true)).toEqual(["A"]);
    expect(setFolderOpen(["A"], "A", true)).toEqual(["A"]);
    expect(setFolderOpen(["A"], "A", false)).toEqual([]);
    expect(setFolderOpen([], "A", false)).toEqual([]);
  });

  it("prunes folders that no longer exist", () => {
    expect(pruneExpanded(["A", "B", "C"], ["A", "C"])).toEqual(["A", "C"]);
  });

  it("serialises without duplicates and does not mutate its input", () => {
    const input = ["A", "A", "B"];
    expect(serializeExpanded(input)).toEqual(["A", "B"]);
    expect(input).toEqual(["A", "A", "B"]);
  });

  it("parses a saved state and drops invalid data", () => {
    expect(parseExpanded(["A", "B", "A"])).toEqual(["A", "B"]);
    expect(parseExpanded(["A", 3, null, "", "B"])).toEqual(["A", "B"]);
    expect(parseExpanded(undefined)).toEqual([]);
    expect(parseExpanded("A")).toEqual([]);
    expect(parseExpanded({ 0: "A" })).toEqual([]);
  });
});
