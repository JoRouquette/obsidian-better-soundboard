/** Pure rules of the sidebar: its tabs, its search outside the folders and its mix. */

export const SIDEBAR_TABS = ["folders", "favorites", "scenes", "recents"] as const;

export type SidebarTab = (typeof SIDEBAR_TABS)[number];

/** Reads the view state back; anything unknown opens the folders. */
export function parseSidebarTab(raw: unknown): SidebarTab {
  return SIDEBAR_TABS.find((tab) => tab === raw) ?? "folders";
}

/** The tab a key of the tab bar leads to, or null when the key does nothing there. */
export function sidebarTabAfterKey(tab: SidebarTab, key: string): SidebarTab | null {
  const count = SIDEBAR_TABS.length;
  const index = SIDEBAR_TABS.indexOf(tab);
  switch (key) {
    case "ArrowRight":
      return SIDEBAR_TABS[(index + 1) % count];
    case "ArrowLeft":
      return SIDEBAR_TABS[(index + count - 1) % count];
    case "Home":
      return SIDEBAR_TABS[0];
    case "End":
      return SIDEBAR_TABS[count - 1];
    default:
      return null;
  }
}

/** True when the name, or one of the extra texts, holds the search (case insensitive). */
export function matchesSearch(
  query: string,
  name: string,
  extra: readonly string[] = [],
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  return [name, ...extra].some((text) => text.toLowerCase().includes(needle));
}

/** The default bands stay in view; the bands of the user and the sort tags fold away. */
export function splitMixRows<Row extends { kind: string; id: string }>(
  rows: readonly Row[],
  defaultBands: readonly string[],
): { main: Row[]; more: Row[] } {
  const isMain = (row: Row) => row.kind === "band" && defaultBands.includes(row.id);
  return { main: rows.filter(isMain), more: rows.filter((row) => !isMain(row)) };
}
