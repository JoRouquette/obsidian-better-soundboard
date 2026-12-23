import { describe, expect, it } from "vitest";
import {
  libraryView,
  MAX_ROWS,
  parseLibraryMode,
  type LibraryViewInput,
} from "../util/libraryView";
import type { TreeFile, TreeSource } from "../util/libraryTree";

function f(path: string): TreeFile {
  return { path, name: path.split("/").pop() ?? path };
}

const source: TreeSource = {
  topFolders: ["Music", "Ambience"],
  byFolder: {
    Music: {
      files: [f("Music/b.mp3"), f("Music/a.mp3")],
      playlists: [
        {
          path: "Music/Boss",
          name: "Boss",
          kind: "folder",
          tracks: [f("Music/Boss/c.mp3")],
        },
        { path: "Music/list.json", name: "list", kind: "json", tracks: [] },
      ],
    },
    Ambience: {
      files: [f("Ambience/rain.mp3"), f("Ambience/wind.mp3")],
      playlists: [],
    },
  },
};

const tagsOf: Record<string, string[]> = {
  "Music/a.mp3": ["calm", "epic"],
  "Music/b.mp3": ["epic"],
  "Ambience/rain.mp3": ["calm"],
};

function input(over: Partial<LibraryViewInput> = {}): LibraryViewInput {
  return {
    source,
    mode: "all",
    query: "",
    tagIds: [],
    order: "asc",
    favorites: [],
    recents: [],
    openFolders: new Set<string>(),
    tagIdsOf: (path) => tagsOf[path] ?? [],
    tagTextOf: (path) => (tagsOf[path] ?? []).join(" "),
    ...over,
  };
}

const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("parseLibraryMode", () => {
  it.each([
    ["all", "all"],
    ["favorites", "favorites"],
    ["recent", "recent"],
    ["Favorites", "all"],
    ["", "all"],
    [undefined, "all"],
    [null, "all"],
    [3, "all"],
    [{}, "all"],
  ])("%j gives %s", (raw, expected) => {
    expect(parseLibraryMode(raw)).toBe(expected);
  });
});

describe("libraryView, all sounds", () => {
  it("shows the closed top folders in their order", () => {
    const view = libraryView(input());
    expect(names(view.rows)).toEqual(["Music", "Ambience"]);
    expect(view.rows.every((r) => r.kind === "folder" && !r.open)).toBe(true);
    expect(view.soundCount).toBe(5);
    expect(view.capped).toBe(false);
  });

  it("opens a folder: sub folders first, then its sounds sorted by name", () => {
    const view = libraryView(input({ openFolders: new Set(["Music"]) }));
    expect(names(view.rows)).toEqual([
      "Music",
      "Boss",
      "a.mp3",
      "b.mp3",
      "Ambience",
    ]);
    expect(view.rows[1]).toMatchObject({
      kind: "folder",
      depth: 1,
      parent: "Music",
      open: false,
    });
    expect(view.rows[2]).toMatchObject({
      kind: "file",
      depth: 1,
      parent: "Music",
    });
  });

  it("opens a nested folder", () => {
    const view = libraryView(
      input({ openFolders: new Set(["Music", "Music/Boss"]) }),
    );
    expect(names(view.rows)).toContain("c.mp3");
    const row = view.rows.find((r) => r.name === "c.mp3");
    expect(row).toMatchObject({ depth: 2, parent: "Music/Boss" });
  });

  it("follows the sort order", () => {
    const view = libraryView(
      input({ order: "desc", openFolders: new Set(["Music"]) }),
    );
    const music = names(view.rows).slice(0, 4);
    expect(music).toEqual(["Music", "Boss", "b.mp3", "a.mp3"]);
  });

  it("opens every folder while a search is active", () => {
    const view = libraryView(input({ query: "rain" }));
    expect(names(view.rows)).toEqual(["Ambience", "rain.mp3"]);
    expect(view.rows[0]?.open).toBe(true);
    expect(view.soundCount).toBe(1);
  });

  it("finds a sound by the text of its tags", () => {
    const view = libraryView(input({ query: "epic" }));
    expect(names(view.rows).filter((n) => n.endsWith(".mp3"))).toEqual([
      "a.mp3",
      "b.mp3",
    ]);
  });

  it("keeps a sound only when it has every checked tag", () => {
    const one = libraryView(input({ tagIds: ["calm"] }));
    expect(names(one.rows).filter((n) => n.endsWith(".mp3"))).toEqual([
      "a.mp3",
      "rain.mp3",
    ]);
    const both = libraryView(input({ tagIds: ["calm", "epic"] }));
    expect(names(both.rows).filter((n) => n.endsWith(".mp3"))).toEqual([
      "a.mp3",
    ]);
    expect(both.soundCount).toBe(1);
  });

  it("drops the folders that no sound is left in", () => {
    const view = libraryView(input({ tagIds: ["calm", "epic"] }));
    expect(names(view.rows)).toEqual(["Music", "a.mp3"]);
  });

  it("gives nothing for a tag no sound has", () => {
    const view = libraryView(input({ tagIds: ["ghost"] }));
    expect(view.rows).toEqual([]);
    expect(view.soundCount).toBe(0);
  });

  it("combines the tags and the search", () => {
    const view = libraryView(input({ tagIds: ["calm"], query: "rain" }));
    expect(names(view.rows)).toEqual(["Ambience", "rain.mp3"]);
  });

  it("copes with a top folder the model does not describe", () => {
    const odd: TreeSource = { topFolders: ["Ghost"], byFolder: {} };
    const view = libraryView(input({ source: odd }));
    expect(names(view.rows)).toEqual(["Ghost"]);
    expect(view.soundCount).toBe(0);
  });
});

describe("libraryView, favorites and recent", () => {
  it("lists the favorites that still exist, sorted by name", () => {
    const view = libraryView(
      input({
        mode: "favorites",
        favorites: ["Music/b.mp3", "Gone/x.mp3", "Ambience/rain.mp3"],
      }),
    );
    expect(names(view.rows)).toEqual(["b.mp3", "rain.mp3"]);
    expect(
      view.rows.every(
        (r) => r.kind === "file" && r.depth === 0 && r.parent === null,
      ),
    ).toBe(true);
    expect(view.soundCount).toBe(2);
  });

  it("keeps the recent order, most recent first", () => {
    const view = libraryView(
      input({
        mode: "recent",
        recents: ["Ambience/wind.mp3", "Music/a.mp3", "Gone/x.mp3"],
      }),
    );
    expect(names(view.rows)).toEqual(["wind.mp3", "a.mp3"]);
  });

  it("applies the tags and the search in a flat mode", () => {
    const favorites = ["Music/a.mp3", "Music/b.mp3", "Ambience/rain.mp3"];
    const tagged = libraryView(
      input({ mode: "favorites", favorites, tagIds: ["calm"] }),
    );
    expect(names(tagged.rows)).toEqual(["a.mp3", "rain.mp3"]);
    const searched = libraryView(
      input({ mode: "favorites", favorites, query: "RAIN" }),
    );
    expect(names(searched.rows)).toEqual(["rain.mp3"]);
  });

  it("never changes the stored lists", () => {
    const favorites = Object.freeze(["Gone/x.mp3", "Music/a.mp3"]);
    const recents = Object.freeze(["Gone/y.mp3"]);
    const view = libraryView(input({ mode: "favorites", favorites, recents }));
    expect(names(view.rows)).toEqual(["a.mp3"]);
    expect(favorites).toEqual(["Gone/x.mp3", "Music/a.mp3"]);
    expect(recents).toEqual(["Gone/y.mp3"]);
  });

  it("is empty when nothing is saved", () => {
    expect(libraryView(input({ mode: "favorites" })).rows).toEqual([]);
    expect(libraryView(input({ mode: "recent" })).rows).toEqual([]);
  });
});

describe("libraryView, the row limit", () => {
  function bigSource(count: number): TreeSource {
    const files = Array.from({ length: count }, (_, i) =>
      f(`Big/s${String(i).padStart(4, "0")}.mp3`),
    );
    return { topFolders: ["Big"], byFolder: { Big: { files, playlists: [] } } };
  }

  it.each([
    [MAX_ROWS - 2, false, MAX_ROWS - 1],
    [MAX_ROWS - 1, false, MAX_ROWS],
    [MAX_ROWS, true, MAX_ROWS + 1],
    [MAX_ROWS + 1, true, MAX_ROWS + 2],
  ])(
    "%i sounds in an open folder: capped %s, %i rows in total",
    (count, capped, total) => {
      const view = libraryView(
        input({ source: bigSource(count), openFolders: new Set(["Big"]) }),
      );
      expect(view.total).toBe(total);
      expect(view.capped).toBe(capped);
      expect(view.rows.length).toBe(Math.min(total, MAX_ROWS));
      expect(view.soundCount).toBe(count);
    },
  );

  it("the limit is 300", () => {
    expect(MAX_ROWS).toBe(300);
  });
});
