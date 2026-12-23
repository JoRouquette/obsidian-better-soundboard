import { describe, expect, it } from "vitest";
import { IDLE } from "../util/isolatedPlayback";
import {
  findNotesLinking,
  isSoundBusy,
  renameSound,
  updateNotes,
  type NoteAccess,
  type RenameDeps,
} from "../util/renameSound";

class FakeEngine {
  calls: string[] = [];
  constructor(private readonly counts: Record<string, number> = {}) {}
  getPathInstanceCount(path: string): number {
    this.calls.push(`count:${path}`);
    return this.counts[path] ?? 0;
  }
  // Anything else the engine could do is recorded as a call that must not happen.
  stop(path: string): void {
    this.calls.push(`stop:${path}`);
  }
  setVolumeForPath(path: string): void {
    this.calls.push(`volume:${path}`);
  }
}

interface Fake {
  deps: RenameDeps;
  engine: FakeEngine;
  renamed: [string, string][];
  persisted: number;
}

function fake(
  over: Partial<RenameDeps> = {},
  playing: Record<string, number> = {},
): Fake {
  const engine = new FakeEngine(playing);
  const state: Fake = {
    engine,
    renamed: [],
    persisted: 0,
    deps: {
      isBusy: (path) => isSoundBusy(path, engine, [], IDLE),
      renameFile: async (from, to) => {
        state.renamed.push([from, to]);
      },
      playlistsCiting: () => [],
      movedAnyway: () => false,
      persist: async () => {
        state.persisted++;
        return true;
      },
      ...over,
    },
  };
  return state;
}

const onlyReads = (engine: FakeEngine) =>
  engine.calls.every((call) => call.startsWith("count:"));

describe("renameSound", () => {
  it("renomme, écrit data.json et rend le nouveau chemin", async () => {
    const f = fake();
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toEqual({
      status: "renamed",
      newPath: "A/Storm.ogg",
      playlists: [],
      persistFailed: false,
    });
    expect(f.renamed).toEqual([["A/Rain.ogg", "A/Storm.ogg"]]);
    expect(f.persisted).toBe(1);
  });

  it("R3 : refuse un son en lecture, sans renommer ni écrire ni appeler le moteur", async () => {
    const f = fake({}, { "A/Rain.ogg": 1 });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toEqual({ status: "busy" });
    expect(f.renamed).toEqual([]);
    expect(f.persisted).toBe(0);
    expect(onlyReads(f.engine)).toBe(true);
  });

  it("R3 : le refus ne lit même pas les listes de lecture", async () => {
    let read = 0;
    const f = fake(
      { playlistsCiting: () => (read++, []) },
      { "A/Rain.ogg": 1 },
    );
    await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(read).toBe(0);
  });

  it("renomme un son quand c'est un autre son qui joue", async () => {
    const f = fake({}, { "A/Wind.ogg": 3 });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome.status).toBe("renamed");
    expect(onlyReads(f.engine)).toBe(true);
  });

  it("R5 : un refus d'Obsidian rend l'erreur, sans écrire data.json", async () => {
    const f = fake({
      renameFile: async () => {
        throw new Error("Destination file already exists!");
      },
    });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toEqual({
      status: "failed",
      message: "Destination file already exists!",
    });
    expect(f.persisted).toBe(0);
  });

  it("R5 : une erreur qui n'est pas une Error garde un texte", async () => {
    const f = fake({
      renameFile: () =>
        new Promise<void>((_resolve, reject) =>
          (reject as (reason: unknown) => void)("boom"),
        ),
    });
    expect(await renameSound(f.deps, "a.ogg", "b.ogg")).toEqual({
      status: "failed",
      message: "boom",
    });
  });

  it("R5 : une erreur sans message reste lisible", async () => {
    const f = fake({ renameFile: () => Promise.reject(new Error("")) });
    expect(await renameSound(f.deps, "a.ogg", "b.ogg")).toEqual({
      status: "failed",
      message: "Error",
    });
  });

  it("R7 : un échec d'écriture de data.json après le renommage est signalé", async () => {
    const f = fake({ persist: async () => false });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toMatchObject({ status: "renamed", persistFailed: true });
    expect(f.renamed).toHaveLength(1);
  });

  it("R6 : nomme les listes JSON qui citent le son, lues avant le renommage", async () => {
    const order: string[] = [];
    const f = fake({
      playlistsCiting: () => {
        order.push("playlists");
        return ["Storms", "Nature"];
      },
      renameFile: async () => {
        order.push("rename");
      },
    });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(order).toEqual(["playlists", "rename"]);
    expect(outcome).toMatchObject({ playlists: ["Storms", "Nature"] });
  });
});
class FakeNotes implements NoteAccess {
  processed: string[] = [];
  constructor(
    public files: Record<string, string>,
    private readonly broken: { read?: string[]; process?: string[] } = {},
  ) {}
  notePaths(): string[] {
    return Object.keys(this.files);
  }
  async read(path: string): Promise<string> {
    if (this.broken.read?.includes(path)) throw new Error("unreadable");
    return this.files[path];
  }
  async process(path: string, change: (text: string) => string): Promise<void> {
    if (this.broken.process?.includes(path)) throw new Error("locked");
    this.processed.push(path);
    this.files[path] = change(this.files[path]);
  }
}

describe("renameSound : échecs partiels", () => {
  it("R5 : une erreur d'Obsidian après le déplacement du fichier reste un renommage", async () => {
    const f = fake({
      renameFile: async () => {
        throw new Error("note locked");
      },
      movedAnyway: (from, to) => from === "A/Rain.ogg" && to === "A/Storm.ogg",
    });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toMatchObject({
      status: "renamed",
      newPath: "A/Storm.ogg",
    });
    expect(f.persisted).toBe(1);
  });

  it("R7 : une écriture de data.json qui lève est signalée, sans lever", async () => {
    const f = fake({
      persist: async () => {
        throw new Error("disk full");
      },
    });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toMatchObject({ status: "renamed", persistFailed: true });
  });

  it("R6 : une lecture des listes qui lève ne bloque pas le renommage", async () => {
    const f = fake({
      playlistsCiting: () => {
        throw new Error("library not ready");
      },
    });
    const outcome = await renameSound(f.deps, "A/Rain.ogg", "A/Storm.ogg");
    expect(outcome).toMatchObject({ status: "renamed", playlists: [] });
    expect(f.renamed).toHaveLength(1);
  });
});

describe("findNotesLinking", () => {
  it("liste les notes qui citent le son, avec le nombre de boutons", async () => {
    const notes = new FakeNotes({
      "n/one.md": "[a](bsb-sound:A/Rain.ogg) [b](bsb-sound:A/Rain.ogg)",
      "n/two.md": "[a](bsb-sound:A/Wind.ogg)",
      "n/three.md": "[a](bsb-exclusive-sound:A/Rain.ogg)",
    });
    const result = await findNotesLinking(notes, "A/Rain.ogg");
    expect(result.hits).toEqual([
      { path: "n/one.md", count: 2 },
      { path: "n/three.md", count: 1 },
    ]);
    expect(result.unreadable).toBe(0);
  });

  it("compte à part une note illisible et continue", async () => {
    const notes = new FakeNotes(
      { "n/one.md": "x", "n/two.md": "[a](bsb-sound:A/Rain.ogg)" },
      { read: ["n/one.md"] },
    );
    const result = await findNotesLinking(notes, "A/Rain.ogg");
    expect(result.unreadable).toBe(1);
    expect(result.hits).toEqual([{ path: "n/two.md", count: 1 }]);
  });

  it("lit plus de notes que la taille d'un lot", async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 60; i++) {
      files[`n/${i}.md`] = i % 20 === 0 ? "[a](bsb-sound:A/Rain.ogg)" : "x";
    }
    const result = await findNotesLinking(new FakeNotes(files), "A/Rain.ogg");
    expect(result.hits.map((hit) => hit.path)).toEqual([
      "n/0.md",
      "n/20.md",
      "n/40.md",
    ]);
  });

  it("compte une note dont la lecture lève tout de suite, sans arrêter la recherche", async () => {
    const notes = new FakeNotes({
      "n/one.md": "[a](bsb-sound:A/Rain.ogg)",
      "n/two.md": "x",
    });
    notes.read = () => {
      throw new Error("gone");
    };
    const result = await findNotesLinking(notes, "A/Rain.ogg");
    expect(result).toEqual({ hits: [], unreadable: 2 });
  });

  it("rend une liste vide pour un coffre sans note", async () => {
    expect(await findNotesLinking(new FakeNotes({}), "A/Rain.ogg")).toEqual({
      hits: [],
      unreadable: 0,
    });
  });
});

describe("updateNotes", () => {
  const both = [
    { path: "n/one.md", count: 1 },
    { path: "n/two.md", count: 1 },
  ];

  it("N1 : ne change que les liens du son dans les notes confirmées", async () => {
    const notes = new FakeNotes({
      "n/one.md":
        "Avant [a](bsb-sound:A/Rain.ogg) [v](bsb-sound:A/Wind.ogg) [r](bsb-sound:A/Rain.ogg.bak)",
      "n/two.md": "[a](bsb-sound:A/Rain.ogg)",
      "n/skip.md": "[a](bsb-sound:A/Rain.ogg)",
    });
    const result = await updateNotes(notes, both, "A/Rain.ogg", "A/Storm.ogg");
    expect(result).toEqual({ updated: 2, failed: [] });
    expect(notes.files["n/one.md"]).toBe(
      "Avant [a](bsb-sound:A/Storm.ogg) [v](bsb-sound:A/Wind.ogg) [r](bsb-sound:A/Rain.ogg.bak)",
    );
    expect(notes.files["n/two.md"]).toBe("[a](bsb-sound:A/Storm.ogg)");
    expect(notes.files["n/skip.md"]).toBe("[a](bsb-sound:A/Rain.ogg)");
    expect(notes.processed).toEqual(["n/one.md", "n/two.md"]);
  });

  it("garde la liste des notes en échec et continue avec les autres", async () => {
    const notes = new FakeNotes(
      {
        "n/one.md": "[a](bsb-sound:A/Rain.ogg)",
        "n/two.md": "[a](bsb-sound:A/Rain.ogg)",
      },
      { process: ["n/one.md"] },
    );
    const result = await updateNotes(notes, both, "A/Rain.ogg", "A/Storm.ogg");
    expect(result).toEqual({ updated: 1, failed: ["n/one.md"] });
    expect(notes.files["n/one.md"]).toBe("[a](bsb-sound:A/Rain.ogg)");
  });

  it("ne compte pas une note qui a changé entre la recherche et l'écriture", async () => {
    const notes = new FakeNotes({ "n/one.md": "plus aucun bouton" });
    const result = await updateNotes(
      notes,
      [{ path: "n/one.md", count: 1 }],
      "A/Rain.ogg",
      "A/Storm.ogg",
    );
    expect(result).toEqual({ updated: 0, failed: [] });
    expect(notes.files["n/one.md"]).toBe("plus aucun bouton");
  });

  it("ne fait rien sans note confirmée", async () => {
    const notes = new FakeNotes({ "n/one.md": "[a](bsb-sound:A/Rain.ogg)" });
    expect(await updateNotes(notes, [], "A/Rain.ogg", "A/Storm.ogg")).toEqual({
      updated: 0,
      failed: [],
    });
    expect(notes.processed).toEqual([]);
  });
});
