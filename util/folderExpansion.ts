/**
 * Pure set of the folders opened in the sidebar. It lives in the view state
 * (getState and setState), never in data.json. Folders start collapsed.
 */

export type ExpandedFolders = readonly string[];

export function isExpanded(expanded: ExpandedFolders, path: string): boolean {
  return expanded.includes(path);
}

/** Opens a folder that is closed, closes a folder that is open. */
export function toggleFolder(expanded: ExpandedFolders, path: string): string[] {
  return isExpanded(expanded, path)
    ? expanded.filter((entry) => entry !== path)
    : [...expanded, path];
}

/** Applies the open or closed state reported by a details element. */
export function setFolderOpen(
  expanded: ExpandedFolders,
  path: string,
  open: boolean,
): string[] {
  if (open === isExpanded(expanded, path)) return [...expanded];
  return toggleFolder(expanded, path);
}

/** Keeps only the folders that still exist, so a renamed folder leaves no trace. */
export function pruneExpanded(
  expanded: ExpandedFolders,
  existingPaths: readonly string[],
): string[] {
  const existing = new Set(existingPaths);
  return expanded.filter((path) => existing.has(path));
}

/** Serialises for the view state. */
export function serializeExpanded(expanded: ExpandedFolders): string[] {
  return [...new Set(expanded)];
}

/** Reads the view state back; anything that is not a list of strings is dropped. */
export function parseExpanded(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items: unknown[] = raw;
  return serializeExpanded(
    items.filter((item): item is string => typeof item === "string" && item.length > 0),
  );
}
