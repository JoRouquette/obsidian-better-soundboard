import { describe, expect, it } from "vitest";
import {
  PAGE_TABS,
  parsePageTab,
  tabForKey,
  type PageTab,
} from "../util/pageTabs";

describe("PAGE_TABS", () => {
  it("lists the three sections in the order of the tab bar", () => {
    expect([...PAGE_TABS]).toEqual(["library", "scene", "settings"]);
  });
});

describe("parsePageTab", () => {
  it.each<[unknown, PageTab]>([
    ["library", "library"],
    ["scene", "scene"],
    ["settings", "settings"],
    ["Scene", "library"],
    ["", "library"],
    ["unknown", "library"],
    [undefined, "library"],
    [null, "library"],
    [2, "library"],
    [{ tab: "scene" }, "library"],
  ])("reads %j as %s", (raw, expected) => {
    expect(parsePageTab(raw)).toBe(expected);
  });
});

describe("tabForKey", () => {
  it.each<[PageTab, string, PageTab]>([
    ["library", "ArrowRight", "scene"],
    ["scene", "ArrowRight", "settings"],
    ["settings", "ArrowRight", "library"],
    ["library", "ArrowLeft", "settings"],
    ["scene", "ArrowLeft", "library"],
    ["settings", "ArrowLeft", "scene"],
    ["scene", "Home", "library"],
    ["library", "Home", "library"],
    ["scene", "End", "settings"],
    ["settings", "End", "settings"],
  ])("from %s, %s goes to %s", (current, key, expected) => {
    expect(tabForKey(current, key)).toBe(expected);
  });

  it.each([
    "ArrowUp",
    "ArrowDown",
    "Enter",
    " ",
    "Tab",
    "a",
    "",
    "PageDown",
    "arrowright",
  ])("leaves the focus alone on %j", (key) => {
    for (const tab of PAGE_TABS) expect(tabForKey(tab, key)).toBeNull();
  });

  it("comes back to the start after a full turn to the right, and to the end to the left", () => {
    let tab: PageTab = "library";
    for (let i = 0; i < PAGE_TABS.length; i++)
      tab = tabForKey(tab, "ArrowRight") ?? tab;
    expect(tab).toBe("library");
    for (let i = 0; i < PAGE_TABS.length; i++)
      tab = tabForKey(tab, "ArrowLeft") ?? tab;
    expect(tab).toBe("library");
  });
});
