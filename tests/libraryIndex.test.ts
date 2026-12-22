import { describe, expect, it } from "vitest";
import type { LibraryFile } from "../util/externalFiles";
import type { LibraryModel, PlaylistInfo } from "../util/fileDiscovery";
import { indexLibrary } from "../util/libraryIndex";
import { TFile } from "./stubs/obsidian";

const file = (path: string): LibraryFile => new TFile(path) as unknown as LibraryFile;

const playlist = (kind: PlaylistInfo["kind"], paths: string[]): PlaylistInfo => ({
  path: `Sounds/${kind}`,
  name: kind,
  parent: "Sounds",
  kind,
  tracks: paths.map(file),
});

describe("indexLibrary", () => {
  it("is empty without a library", () => {
    expect(indexLibrary(undefined).size).toBe(0);
  });

  it("holds the files of each top folder and the tracks of its folder playlists", () => {
    const library: LibraryModel = {
      topFolders: ["Sounds", "Music"],
      byFolder: {
        Sounds: {
          folder: "Sounds",
          files: [file("Sounds/rain.mp3")],
          playlists: [playlist("folder", ["Sounds/folder/a.mp3"])],
        },
        Music: { folder: "Music", files: [file("Music/theme.mp3")], playlists: [] },
      },
      allSingles: [],
    };
    expect([...indexLibrary(library).keys()].sort()).toEqual([
      "Music/theme.mp3",
      "Sounds/folder/a.mp3",
      "Sounds/rain.mp3",
    ]);
  });

  it("leaves out the tracks of a JSON playlist and the files of a folder that is not on the list", () => {
    const library: LibraryModel = {
      topFolders: ["Sounds"],
      byFolder: {
        Sounds: {
          folder: "Sounds",
          files: [file("Sounds/rain.mp3")],
          playlists: [playlist("json", ["Sounds/json/b.mp3"])],
        },
        Other: { folder: "Other", files: [file("Other/x.mp3")], playlists: [] },
      },
      allSingles: [file("root.mp3")],
    };
    expect([...indexLibrary(library).keys()]).toEqual(["Sounds/rain.mp3"]);
  });

  it("skips a top folder that has no content", () => {
    const library: LibraryModel = { topFolders: ["Ghost"], byFolder: {}, allSingles: [] };
    expect(indexLibrary(library).size).toBe(0);
  });
});
