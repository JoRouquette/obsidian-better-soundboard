import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLocale } from "../i18n";
import {
  addTagAndAssign,
  applyTagResult,
  buildOptions,
  defaultActiveIndex,
  describeSuggestions,
  findTagByName,
  foldForSearch,
  MAX_SUGGESTIONS,
  offersCreation,
  optionName,
  pickOnEnter,
  removeTagId,
  suggestTags,
  type AddTagSuccess,
} from "../util/tagField";
import { MAX_NAME_LENGTH, type SoundTag } from "../util/soundTags";

beforeEach(() => setLocale("en"));
afterEach(() => setLocale("en"));

const TAGS: SoundTag[] = [
  { id: "tag-1", name: "Rain" },
  { id: "tag-2", name: "Battle" },
  { id: "tag-3", name: "Épique" },
];

describe("addTagAndAssign: refused names", () => {
  const refused: [string, string, string][] = [
    ["an empty name", "", "Type a name."],
    ["a name of spaces", "   ", "Type a name."],
    [
      "a name that is too long",
      "x".repeat(MAX_NAME_LENGTH + 1),
      `A name has ${MAX_NAME_LENGTH} characters at most.`,
    ],
  ];
  it.each(refused)(
    "refuses %s with the usage message",
    (_label, raw, error) => {
      expect(addTagAndAssign(TAGS, ["tag-1"], raw)).toEqual({
        ok: false,
        error,
      });
    },
  );

  it("accepts a name of exactly the longest length", () => {
    const name = "y".repeat(MAX_NAME_LENGTH);
    const result = addTagAndAssign(TAGS, [], name);
    expect(result.ok).toBe(true);
  });

  it("measures the length after trimming", () => {
    const result = addTagAndAssign(
      TAGS,
      [],
      ` ${"y".repeat(MAX_NAME_LENGTH)} `,
    );
    expect(result.ok).toBe(true);
  });
});

describe("addTagAndAssign: a tag that exists", () => {
  const same: [string, string][] = [
    ["the same case", "Battle"],
    ["another case", "bAtTlE"],
    ["spaces around", "  Battle  "],
  ];
  it.each(same)(
    "gives the existing tag (%s) and creates nothing",
    (_l, raw) => {
      const result = addTagAndAssign(TAGS, ["tag-1"], raw);
      expect(result).toEqual({
        ok: true,
        tags: TAGS,
        tagIds: ["tag-1", "tag-2"],
        tagId: "tag-2",
        created: false,
      });
    },
  );

  it("is idempotent when the sound has the tag already", () => {
    const result = addTagAndAssign(TAGS, ["tag-2", "tag-1"], "battle");
    expect(result).toEqual({
      ok: true,
      tags: TAGS,
      tagIds: ["tag-2", "tag-1"],
      tagId: "tag-2",
      created: false,
    });
  });

  it("does not treat an accent as the same letter", () => {
    const result = addTagAndAssign(TAGS, [], "Epique");
    expect(result.ok && result.created).toBe(true);
  });

  it("returns copies, not the lists it received", () => {
    const assigned = ["tag-1"];
    const result = addTagAndAssign(TAGS, assigned, "Rain");
    if (!result.ok) throw new Error("expected ok");
    expect(result.tags).not.toBe(TAGS);
    expect(result.tagIds).not.toBe(assigned);
  });
});

describe("addTagAndAssign: a new tag", () => {
  it("creates the tag at the end and gives it", () => {
    const result = addTagAndAssign(TAGS, ["tag-1"], "  Door ");
    expect(result).toEqual({
      ok: true,
      tags: [...TAGS, { id: "tag-4", name: "Door" }],
      tagIds: ["tag-1", "tag-4"],
      tagId: "tag-4",
      created: true,
    });
  });

  it("creates the first tag of an empty list", () => {
    expect(addTagAndAssign([], [], "Door")).toEqual({
      ok: true,
      tags: [{ id: "tag-1", name: "Door" }],
      tagIds: ["tag-1"],
      tagId: "tag-1",
      created: true,
    });
  });

  it("never reuses the id of a tag that exists", () => {
    const tags: SoundTag[] = [
      { id: "tag-2", name: "A" },
      { id: "tag-3", name: "B" },
    ];
    const result = addTagAndAssign(tags, [], "C");
    if (!result.ok) throw new Error("expected ok");
    expect(result.tagId).toBe("tag-4");
    expect(new Set(result.tags.map((t) => t.id)).size).toBe(3);
  });

  it("leaves the other tags and the other assignments as they are", () => {
    const assigned = ["tag-3", "tag-1"];
    const result = addTagAndAssign(TAGS, assigned, "Door");
    if (!result.ok) throw new Error("expected ok");
    expect(result.tags.slice(0, 3)).toEqual(TAGS);
    expect(result.tagIds.slice(0, 2)).toEqual(["tag-3", "tag-1"]);
    expect(assigned).toEqual(["tag-3", "tag-1"]);
    expect(TAGS).toHaveLength(3);
  });
});

describe("removeTagId", () => {
  it("removes the id and keeps the order of the others", () => {
    expect(removeTagId(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });
  it("changes nothing when the sound lacks the id", () => {
    expect(removeTagId(["a"], "z")).toEqual(["a"]);
  });
  it("returns a new list", () => {
    const ids = ["a"];
    expect(removeTagId(ids, "z")).not.toBe(ids);
  });
});

describe("foldForSearch", () => {
  it("drops the case and the accents", () => {
    expect(foldForSearch("ÉpiQUE Ça")).toBe("epique ca");
  });
});

describe("suggestTags", () => {
  const names = (list: SoundTag[]) => list.map((t) => t.name);

  it("gives every tag the sound lacks for an empty input", () => {
    expect(names(suggestTags(TAGS, ["tag-2"], ""))).toEqual(["Rain", "Épique"]);
  });

  it("treats an input of spaces as empty", () => {
    expect(names(suggestTags(TAGS, [], "   "))).toHaveLength(3);
  });

  it("matches a part of the name, without case and accents", () => {
    expect(names(suggestTags(TAGS, [], "EPI"))).toEqual(["Épique"]);
    expect(names(suggestTags(TAGS, [], "ttl"))).toEqual(["Battle"]);
  });

  it("never suggests a tag the sound has", () => {
    expect(suggestTags(TAGS, ["tag-1"], "rain")).toEqual([]);
  });

  it("gives nothing when nothing matches", () => {
    expect(suggestTags(TAGS, [], "zzz")).toEqual([]);
  });

  it("puts the names that start with the input first, then keeps the list order", () => {
    const tags: SoundTag[] = [
      { id: "1", name: "Big rain" },
      { id: "2", name: "Rainstorm" },
      { id: "3", name: "Brain" },
      { id: "4", name: "Rain" },
    ];
    expect(names(suggestTags(tags, [], "rain"))).toEqual([
      "Rain",
      "Rainstorm",
      "Big rain",
      "Brain",
    ]);
  });

  it("is capped", () => {
    const many: SoundTag[] = Array.from({ length: 20 }, (_v, i) => ({
      id: `t${i}`,
      name: `Tag ${i}`,
    }));
    const out = suggestTags(many, [], "tag");
    expect(out).toHaveLength(MAX_SUGGESTIONS);
    expect(out[0]?.id).toBe("t0");
    expect(MAX_SUGGESTIONS).toBe(8);
  });
});

describe("offersCreation", () => {
  const cases: [string, string, boolean][] = [
    ["an empty input", "", false],
    ["an input of spaces", "  ", false],
    ["an exact name", "Rain", false],
    ["an exact name in another case", " rAIN ", false],
    ["a part of a name", "Rai", true],
    ["a new name", "Door", true],
    ["a name with another accent", "Epique", true],
  ];
  it.each(cases)("%s", (_label, query, expected) => {
    expect(offersCreation(TAGS, query)).toBe(expected);
  });
});

describe("addTagAndAssign: limits, in full", () => {
  it("stores a name of exactly the longest length, with its id", () => {
    const name = "y".repeat(MAX_NAME_LENGTH);
    expect(addTagAndAssign(TAGS, ["tag-1"], name)).toEqual({
      ok: true,
      tags: [...TAGS, { id: "tag-4", name }],
      tagIds: ["tag-1", "tag-4"],
      tagId: "tag-4",
      created: true,
    });
  });

  it("refuses one character more, even between spaces", () => {
    const error = `A name has ${MAX_NAME_LENGTH} characters at most.`;
    expect(
      addTagAndAssign(TAGS, [], `  ${"y".repeat(MAX_NAME_LENGTH + 1)}  `),
    ).toEqual({ ok: false, error });
  });

  it("trims a no-break space like a space", () => {
    const nbsp = "\u00a0";
    const name = "z".repeat(MAX_NAME_LENGTH - 1);
    expect(addTagAndAssign(TAGS, [], `${name}${nbsp}`)).toEqual({
      ok: true,
      tags: [...TAGS, { id: "tag-4", name }],
      tagIds: ["tag-4"],
      tagId: "tag-4",
      created: true,
    });
    expect(
      addTagAndAssign(TAGS, [], `${"z".repeat(MAX_NAME_LENGTH + 1)}${nbsp}`),
    ).toEqual({
      ok: false,
      error: `A name has ${MAX_NAME_LENGTH} characters at most.`,
    });
  });

  it("finds a duplicate between no-break spaces", () => {
    const nbsp = "\u00a0";
    const result = addTagAndAssign(TAGS, [], `${nbsp}rain${nbsp}`);
    expect(result).toMatchObject({ ok: true, tagId: "tag-1", created: false });
  });

  it("compares the case, not the accents: ÉPIQUE is Épique, epique is new", () => {
    expect(addTagAndAssign(TAGS, [], "ÉPIQUE")).toMatchObject({
      ok: true,
      tagId: "tag-3",
      created: false,
    });
    expect(addTagAndAssign(TAGS, [], "epique")).toMatchObject({
      ok: true,
      created: true,
    });
  });

  it("keeps inner spaces as they are: two spaces make another name (known limit)", () => {
    const tags: SoundTag[] = [{ id: "tag-1", name: "Big rain" }];
    expect(addTagAndAssign(tags, [], "Big  rain")).toMatchObject({
      ok: true,
      created: true,
    });
  });

  it("returns a tag that is in the tags it returns, whatever the case", () => {
    for (const raw of ["Rain", "rain", "Door", " New one "]) {
      const result = addTagAndAssign(TAGS, ["tag-2"], raw);
      if (!result.ok) throw new Error("expected ok");
      expect(result.tags.some((t) => t.id === result.tagId)).toBe(true);
      expect(result.tagIds).toContain(result.tagId);
    }
  });
});

describe("duplicate rule: the case only, as in the Usage tab", () => {
  it("offers to create epique, yet suggests Épique (wanted behaviour)", () => {
    expect(offersCreation(TAGS, "epique")).toBe(true);
    expect(suggestTags(TAGS, [], "epique").map((t) => t.name)).toEqual([
      "Épique",
    ]);
  });
});

describe("suggestTags: more cases", () => {
  const ids = (list: SoundTag[]) => list.map((t) => t.id);

  it("drops the tags the sound has before the cut", () => {
    const many: SoundTag[] = Array.from({ length: 20 }, (_v, i) => ({
      id: `t${i}`,
      name: `Tag ${i}`,
    }));
    const assigned = many.slice(0, 8).map((t) => t.id);
    expect(ids(suggestTags(many, assigned, ""))).toEqual([
      "t8",
      "t9",
      "t10",
      "t11",
      "t12",
      "t13",
      "t14",
      "t15",
    ]);
  });

  it("cuts the names that start with the input before the others", () => {
    const tags: SoundTag[] = [
      { id: "h", name: "A storm" },
      ...Array.from({ length: 9 }, (_v, i) => ({
        id: `s${i}`,
        name: `Storm ${i}`,
      })),
    ];
    expect(ids(suggestTags(tags, [], "storm"))).toEqual([
      "s0",
      "s1",
      "s2",
      "s3",
      "s4",
      "s5",
      "s6",
      "s7",
    ]);
  });

  it("puts the exact name first, even after names that start with it", () => {
    const tags: SoundTag[] = [
      { id: "1", name: "Épique long" },
      { id: "2", name: "Le épique" },
      { id: "3", name: "EPIQUE" },
    ];
    expect(ids(suggestTags(tags, [], "épique"))).toEqual(["3", "1", "2"]);
  });

  it("matches an accented query", () => {
    expect(ids(suggestTags(TAGS, [], "épi"))).toEqual(["tag-3"]);
  });

  it("gives nothing for an empty list of tags", () => {
    expect(suggestTags([], [], "a")).toEqual([]);
    expect(suggestTags([], [], "")).toEqual([]);
  });
});

describe("offersCreation: with addTagAndAssign", () => {
  it("offers a name of 61 characters, which addTagAndAssign then refuses", () => {
    const long = "w".repeat(MAX_NAME_LENGTH + 1);
    expect(offersCreation(TAGS, long)).toBe(true);
    expect(addTagAndAssign(TAGS, [], long).ok).toBe(false);
  });

  it("offers exactly what addTagAndAssign would create", () => {
    for (const raw of ["Rain", "RAIN", " Door ", "Rai", "", "  "]) {
      const result = addTagAndAssign(TAGS, [], raw);
      expect(offersCreation(TAGS, raw)).toBe(result.ok && result.created);
    }
  });
});

describe("findTagByName", () => {
  it("finds a tag without the case and the spaces around", () => {
    expect(findTagByName(TAGS, "  rAIN ")).toEqual(TAGS[0]);
  });
  it("finds nothing for an empty name or an unknown one", () => {
    expect(findTagByName(TAGS, "")).toBeUndefined();
    expect(findTagByName(TAGS, "  ")).toBeUndefined();
    expect(findTagByName(TAGS, "Rai")).toBeUndefined();
  });
});

describe("buildOptions, defaultActiveIndex, optionName", () => {
  it("lists the matching tags, then the creation of the typed name", () => {
    const options = buildOptions(TAGS, [], " ra ");
    expect(options).toEqual([
      { kind: "tag", tag: TAGS[0] },
      { kind: "create", name: "ra" },
    ]);
    expect(options.map(optionName)).toEqual(["Rain", "ra"]);
  });

  it("has no creation line for an exact name", () => {
    expect(buildOptions(TAGS, [], "rain")).toEqual([
      { kind: "tag", tag: TAGS[0] },
    ]);
  });

  it("has no creation line for an empty input", () => {
    expect(buildOptions(TAGS, ["tag-1", "tag-2"], "")).toEqual([
      { kind: "tag", tag: TAGS[2] },
    ]);
  });

  it("has only the creation line when nothing matches", () => {
    expect(buildOptions(TAGS, [], "zzz")).toEqual([
      { kind: "create", name: "zzz" },
    ]);
  });

  it("activates the first line, or none", () => {
    expect(defaultActiveIndex(buildOptions(TAGS, [], "zzz"))).toBe(0);
    expect(defaultActiveIndex(buildOptions(TAGS, [], "ra"))).toBe(0);
    expect(defaultActiveIndex([])).toBe(-1);
  });
});

describe("pickOnEnter", () => {
  const options = buildOptions(TAGS, [], "ra");

  it("takes the active line: a tag", () => {
    expect(pickOnEnter(options, 0, "ra")).toEqual({
      kind: "assign",
      name: "Rain",
    });
  });

  it("takes the active line: the creation", () => {
    expect(pickOnEnter(options, 1, "ra")).toEqual({
      kind: "assign",
      name: "ra",
    });
  });

  it("takes the typed name when no line is active", () => {
    expect(pickOnEnter([], -1, "Door")).toEqual({
      kind: "assign",
      name: "Door",
    });
  });

  it("ignores an index that is out of the list", () => {
    expect(pickOnEnter(options, 5, "Door")).toEqual({
      kind: "assign",
      name: "Door",
    });
    expect(pickOnEnter(options, -1, "")).toEqual({ kind: "none" });
  });

  it("does nothing on an empty field without an active line", () => {
    expect(pickOnEnter([], -1, "")).toEqual({ kind: "none" });
    expect(pickOnEnter([], -1, "   ")).toEqual({ kind: "none" });
  });
});

describe("describeSuggestions", () => {
  it("says no match, one suggestion, or the count", () => {
    expect(describeSuggestions(0)).toBe("No match");
    expect(describeSuggestions(1)).toBe("1 suggestion");
    expect(describeSuggestions(3)).toBe("3 suggestions");
  });

  it("speaks French: no match, then a suggestion count that agrees", () => {
    setLocale("fr");
    expect(describeSuggestions(0)).toBe("Aucune correspondance");
    expect(describeSuggestions(1)).toBe("1 suggestion");
    expect(describeSuggestions(3)).toBe("3 suggestions");
  });
});

describe("applyTagResult", () => {
  function fake(failOn?: "tags" | "ids", failUndo?: "tags" | "ids") {
    const calls: string[] = [];
    const errors: unknown[] = [];
    let undoing = false;
    const writer = {
      setSoundTags(tags: SoundTag[]) {
        calls.push(`tags:${tags.map((t) => t.id).join(",")}`);
        if ((failOn === "tags" && !undoing) || failUndo === "tags")
          throw new Error("tags");
      },
      setTagIdsForPath(path: string, ids: readonly string[]) {
        calls.push(`ids:${path}:${ids.join(",")}`);
        if (failOn === "ids" && !undoing) {
          undoing = true;
          throw new Error("ids");
        }
        if (failUndo === "ids") throw new Error("undo ids");
      },
    };
    return { writer, calls, errors, report: (e: unknown) => errors.push(e) };
  }
  const before = { tags: TAGS, ids: ["tag-1"] };

  function created(): AddTagSuccess {
    const r = addTagAndAssign(TAGS, ["tag-1"], "Door");
    if (!r.ok) throw new Error("expected ok");
    return r;
  }
  function existing(): AddTagSuccess {
    const r = addTagAndAssign(TAGS, ["tag-1"], "Battle");
    if (!r.ok) throw new Error("expected ok");
    return r;
  }

  it("writes the tags, then the tags of the sound, for a creation", () => {
    const f = fake();
    expect(applyTagResult(f.writer, "a.wav", before, created(), f.report)).toBe(
      true,
    );
    expect(f.calls).toEqual([
      "tags:tag-1,tag-2,tag-3,tag-4",
      "ids:a.wav:tag-1,tag-4",
    ]);
  });

  it("writes only the tags of the sound for an existing tag", () => {
    const f = fake();
    expect(
      applyTagResult(f.writer, "a.wav", before, existing(), f.report),
    ).toBe(true);
    expect(f.calls).toEqual(["ids:a.wav:tag-1,tag-2"]);
  });

  it("writes nothing when the sound has the tag already", () => {
    const f = fake();
    const r = addTagAndAssign(TAGS, ["tag-1"], "Rain");
    if (!r.ok) throw new Error("expected ok");
    expect(applyTagResult(f.writer, "a.wav", before, r, f.report)).toBe(true);
    expect(f.calls).toEqual([]);
  });

  it("undoes the creation when the second write throws", () => {
    const f = fake("ids");
    expect(applyTagResult(f.writer, "a.wav", before, created(), f.report)).toBe(
      false,
    );
    expect(f.calls).toEqual([
      "tags:tag-1,tag-2,tag-3,tag-4",
      "ids:a.wav:tag-1,tag-4",
      "tags:tag-1,tag-2,tag-3",
    ]);
    expect(f.errors).toHaveLength(1);
  });

  it("puts the tags of the sound back when an existing tag could not be written", () => {
    const f = fake("ids");
    expect(
      applyTagResult(f.writer, "a.wav", before, existing(), f.report),
    ).toBe(false);
    expect(f.calls).toEqual([
      "ids:a.wav:tag-1,tag-2",
      "tags:tag-1,tag-2,tag-3",
      "ids:a.wav:tag-1",
    ]);
  });

  it("undoes the tags when the first write throws", () => {
    const f = fake("tags");
    expect(applyTagResult(f.writer, "a.wav", before, created(), f.report)).toBe(
      false,
    );
    expect(f.calls).toEqual([
      "tags:tag-1,tag-2,tag-3,tag-4",
      "tags:tag-1,tag-2,tag-3",
    ]);
  });

  it("reports a failing undo and still tries the other undo", () => {
    const f = fake("ids", "tags");
    expect(
      applyTagResult(f.writer, "a.wav", before, existing(), f.report),
    ).toBe(false);
    expect(f.calls).toEqual([
      "ids:a.wav:tag-1,tag-2",
      "tags:tag-1,tag-2,tag-3",
      "ids:a.wav:tag-1",
    ]);
    expect(f.errors).toHaveLength(2);
  });

  it("does not throw when every undo fails", () => {
    const f = fake("ids", "ids");
    expect(() =>
      applyTagResult(f.writer, "a.wav", before, existing(), f.report),
    ).not.toThrow();
    expect(f.errors.length).toBeGreaterThanOrEqual(2);
  });
});
