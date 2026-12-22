import { describe, expect, it } from "vitest";
import { ICON_SVGS, SORT_ASC_ICON, SORT_DESC_ICON } from "../util/iconSvg";

describe("iconSvg", () => {
  it("draws both sort icons", () => {
    expect(ICON_SVGS[SORT_ASC_ICON]).toContain("<path");
    expect(ICON_SVGS[SORT_DESC_ICON]).toContain("<path");
  });

  it("holds exactly the two sort icons", () => {
    expect(Object.keys(ICON_SVGS).sort()).toEqual([SORT_ASC_ICON, SORT_DESC_ICON].sort());
  });

  it("gives the two sort icons different ids and different drawings", () => {
    expect(SORT_ASC_ICON).not.toBe(SORT_DESC_ICON);
    expect(ICON_SVGS[SORT_ASC_ICON]).not.toBe(ICON_SVGS[SORT_DESC_ICON]);
  });

  it("follows the text colour of the theme", () => {
    for (const svg of Object.values(ICON_SVGS)) {
      expect(svg).toContain("currentColor");
    }
  });
});
