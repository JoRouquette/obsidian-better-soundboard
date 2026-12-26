/** The sections of the setup page, in the order of the tab bar. */
export const PAGE_TABS = ['library', 'scene', 'settings'] as const;

export type PageTab = (typeof PAGE_TABS)[number];

/** Reads the tab saved in the view state; anything unknown opens the library. */
export function parsePageTab(raw: unknown): PageTab {
  return PAGE_TABS.find((tab) => tab === raw) ?? 'library';
}

/**
 * The tab that a key moves the focus to, or null when the key is not for the tab bar.
 * Arrows wrap around at both ends; Home and End jump to the first and last tab.
 */
export function tabForKey(current: PageTab, key: string): PageTab | null {
  const last = PAGE_TABS.length - 1;
  const index = PAGE_TABS.indexOf(current);
  switch (key) {
    case 'ArrowRight':
      return PAGE_TABS[index === last ? 0 : index + 1];
    case 'ArrowLeft':
      return PAGE_TABS[index === 0 ? last : index - 1];
    case 'Home':
      return PAGE_TABS[0];
    case 'End':
      return PAGE_TABS[last];
    default:
      return null;
  }
}
