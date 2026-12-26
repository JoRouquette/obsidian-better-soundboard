import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLocale } from "../i18n";
import {
  MAX_ROW_PILLS,
  describeRowTags,
  joinTagNames,
  moreLabel,
  rowTagPills,
  tagFilterSummary,
} from "../util/tagPills";

beforeEach(() => setLocale("en"));
afterEach(() => setLocale("en"));

const TAGS = [
  { id: "a", name: "Forest" },
  { id: "b", name: "Battle" },
  { id: "c", name: "Tavern" },
  { id: "d", name: "Storm" },
];

describe("rowTagPills", () => {
  it("shows two names and counts the others by default", () => {
    expect(MAX_ROW_PILLS).toBe(2);
    expect(rowTagPills(TAGS, ["a", "b", "c", "d"])).toEqual({
      shown: ["Forest", "Battle"],
      hidden: 2,
      all: ["Forest", "Battle", "Tavern", "Storm"],
    });
  });

  it("keeps the order the user gave, not the order of the tag list", () => {
    expect(rowTagPills(TAGS, ["d", "a"]).shown).toEqual(["Storm", "Forest"]);
  });

  it.each([
    [[], 0, 0],
    [["a"], 1, 0],
    [["a", "b"], 2, 0],
    [["a", "b", "c"], 2, 1],
  ])("with ids %j draws %i pills and counts %i", (ids, shown, hidden) => {
    const result = rowTagPills(TAGS, ids);
    expect(result.shown).toHaveLength(shown);
    expect(result.hidden).toBe(hidden);
  });

  it("leaves out a tag that no longer exists", () => {
    expect(rowTagPills(TAGS, ["gone", "a"])).toEqual({
      shown: ["Forest"],
      hidden: 0,
      all: ["Forest"],
    });
  });

  it("counts a tag given twice once", () => {
    expect(rowTagPills(TAGS, ["a", "a", "b"]).all).toEqual([
      "Forest",
      "Battle",
    ]);
  });

  it("counts a tag given twice before the cut once", () => {
    const result = rowTagPills(TAGS, ["a", "a", "b", "c"]);
    expect(result.shown).toEqual(["Forest", "Battle"]);
    expect(result.hidden).toBe(1);
  });

  it("does not count an unknown tag as hidden", () => {
    expect(rowTagPills(TAGS, ["x", "y", "z"])).toEqual({
      shown: [],
      hidden: 0,
      all: [],
    });
  });

  it("draws two tags of the same name as two pills", () => {
    const twins = [
      { id: "x", name: "Calm" },
      { id: "y", name: "Calm" },
    ];
    expect(rowTagPills(twins, ["x", "y"]).shown).toEqual(["Calm", "Calm"]);
  });

  it("counts ten tags as two pills and eight more", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      id: `t${i}`,
      name: `Tag ${i}`,
    }));
    const result = rowTagPills(
      many,
      many.map((tag) => tag.id),
    );
    expect(result.shown).toHaveLength(2);
    expect(result.hidden).toBe(8);
    expect(moreLabel(result.hidden)).toBe("+8");
  });

  it("leaves out a tag whose name is empty or only spaces", () => {
    const odd = [
      { id: "e", name: "" },
      { id: "s", name: "   " },
      { id: "k", name: "Keep" },
    ];
    expect(rowTagPills(odd, ["e", "s", "k"])).toEqual({
      shown: ["Keep"],
      hidden: 0,
      all: ["Keep"],
    });
  });

  it("honours another limit", () => {
    expect(rowTagPills(TAGS, ["a", "b", "c"], 3)).toEqual({
      shown: ["Forest", "Battle", "Tavern"],
      hidden: 0,
      all: ["Forest", "Battle", "Tavern"],
    });
    expect(rowTagPills(TAGS, ["a", "b", "c"], 1).hidden).toBe(2);
  });

  it.each([
    [0, 0, 3],
    [-3, 0, 3],
    [1.9, 1, 2],
    [Number.NaN, 2, 1],
    [Number.POSITIVE_INFINITY, 2, 1],
  ])("reads the limit %f as %i shown", (max, shown, hidden) => {
    const result = rowTagPills(TAGS, ["a", "b", "c"], max);
    expect(result.shown).toHaveLength(shown);
    expect(result.hidden).toBe(hidden);
  });

  it("does not change frozen inputs", () => {
    const frozenTags = Object.freeze(
      TAGS.map((tag) => Object.freeze({ ...tag })),
    );
    const frozenIds = Object.freeze(["a", "a", "b", "c"]);
    expect(() => rowTagPills(frozenTags, frozenIds)).not.toThrow();
    expect(frozenIds).toEqual(["a", "a", "b", "c"]);
    expect(frozenTags.map((tag) => tag.name)).toEqual([
      "Forest",
      "Battle",
      "Tavern",
      "Storm",
    ]);
  });
});

describe("moreLabel", () => {
  it.each([
    [1, "+1"],
    [8, "+8"],
    [12, "+12"],
  ])("writes %i as %s", (hidden, expected) => {
    expect(moreLabel(hidden)).toBe(expected);
  });
});

describe("joinTagNames", () => {
  it("separates names with a semicolon, so a comma in a name stays readable", () => {
    expect(joinTagNames(["Rain, heavy", "Wind"])).toBe("Rain, heavy; Wind");
    expect(joinTagNames(["Solo"])).toBe("Solo");
    expect(joinTagNames([])).toBe("");
  });
});

describe("describeRowTags", () => {
  it("is empty without a tag", () => {
    expect(describeRowTags([])).toBe("");
  });

  it("says Tag for one and Tags for several", () => {
    expect(describeRowTags(["Forest"])).toBe("Tag: Forest");
    expect(describeRowTags(["Forest", "Battle"])).toBe("Tags: Forest; Battle");
  });

  it("keeps a comma inside a name", () => {
    expect(describeRowTags(["Rain, heavy", "Wind"])).toBe(
      "Tags: Rain, heavy; Wind",
    );
  });

  it("ignores empty names", () => {
    expect(describeRowTags(["", "  "])).toBe("");
    expect(describeRowTags(["", "Forest"])).toBe("Tag: Forest");
  });
});

describe("tagFilterSummary", () => {
  it.each([
    [0, 0, "Filter by tags (none yet)"],
    [0, -1, "Filter by tags (none yet)"],
    [2, 0, "Filter by tags (none yet)"],
    [0, 4, "Filter by tags"],
    [-1, 4, "Filter by tags"],
    [1, 4, "Filter by tags (1 selected)"],
    [3, 4, "Filter by tags (3 selected)"],
  ])("with %i active of %i tags reads %j", (active, total, expected) => {
    expect(tagFilterSummary(active, total)).toBe(expected);
  });
});

describe("in French", () => {
  beforeEach(() => setLocale("fr"));

  it("says the tags of a row with a space before the colon", () => {
    expect(describeRowTags(["Forêt"])).toBe("Tag\u00a0: Forêt");
    expect(describeRowTags(["Forêt", "Combat"])).toBe("Tags\u00a0: Forêt; Combat");
    expect(describeRowTags([])).toBe("");
  });

  it("titles the tag filter and agrees the count of selected tags", () => {
    expect(tagFilterSummary(0, 0)).toBe("Filtrer par tags (aucun)");
    expect(tagFilterSummary(0, 4)).toBe("Filtrer par tags");
    expect(tagFilterSummary(1, 4)).toBe("Filtrer par tags (1 sélectionné)");
    expect(tagFilterSummary(2, 4)).toBe("Filtrer par tags (2 sélectionnés)");
    expect(tagFilterSummary(3, 4)).toBe("Filtrer par tags (3 sélectionnés)");
  });
});
