/**
 * The rows of the Library panel of the setup page: which sounds show, in which
 * mode, for which search and tags. Pure module (no DOM, no Obsidian import).
 */

import {
  buildTree,
  filterTree,
  folderPaths,
  sortFiles,
  treeFiles,
  type FolderNode,
  type SortOrder,
  type TreeFile,
  type TreeSource,
} from "./libraryTree";

export const LIBRARY_MODES = ["all", "favorites", "recent"] as const;
export type LibraryMode = (typeof LIBRARY_MODES)[number];

/** At most this many rows are drawn at once: a big library is not drawn in one block. */
export const MAX_ROWS = 300;

/** A mode read from saved state: anything unknown is "all". */
export function parseLibraryMode(raw: unknown): LibraryMode {
  return LIBRARY_MODES.find((mode) => mode === raw) ?? "all";
}

export interface LibraryViewInput {
  source: TreeSource;
  mode: LibraryMode;
  query: string;
  /** A sound must carry every one of these tags to show. */
  tagIds: readonly string[];
  order: SortOrder;
  favorites: readonly string[];
  recents: readonly string[];
  /** Folders the user opened; a search or a tag filter opens them all. */
  openFolders: ReadonlySet<string>;
  tagIdsOf: (path: string) => readonly string[];
  /** The names of the tags of a sound, joined: the search finds a sound by them. */
  tagTextOf: (path: string) => string;
}

export interface LibraryRow {
  kind: "folder" | "file";
  path: string;
  name: string;
  /** 0 for a top folder or a sound of a flat list. */
  depth: number;
  parent: string | null;
  /** Folders only. */
  open: boolean;
}

export interface LibraryView {
  /** The rows to draw, at most MAX_ROWS. */
  rows: LibraryRow[];
  /** The rows there would be without the limit. */
  total: number;
  capped: boolean;
  /** The sounds that match, whether their folder is open or not. */
  soundCount: number;
}

function hasEveryTag(
  path: string,
  tagIds: readonly string[],
  tagIdsOf: (path: string) => readonly string[],
): boolean {
  if (tagIds.length === 0) return true;
  const own = tagIdsOf(path);
  return tagIds.every((id) => own.includes(id));
}

/** Keeps the sounds with every tag, and the folders that still hold one. */
function keepTagged(
  nodes: readonly FolderNode[],
  tagIds: readonly string[],
  tagIdsOf: (path: string) => readonly string[],
): FolderNode[] {
  if (tagIds.length === 0) return [...nodes];
  const walk = (node: FolderNode): FolderNode | null => {
    const children = node.children
      .map(walk)
      .filter((child): child is FolderNode => child !== null);
    const files = node.files.filter((file) =>
      hasEveryTag(file.path, tagIds, tagIdsOf),
    );
    return files.length > 0 || children.length > 0
      ? { ...node, files, children }
      : null;
  };
  return nodes.map(walk).filter((node): node is FolderNode => node !== null);
}

function flatten(
  nodes: readonly FolderNode[],
  depth: number,
  parent: string | null,
  isOpen: (path: string) => boolean,
  out: LibraryRow[],
): void {
  for (const node of nodes) {
    const open = isOpen(node.path);
    out.push({
      kind: "folder",
      path: node.path,
      name: node.name,
      depth,
      parent,
      open,
    });
    if (!open) continue;
    flatten(node.children, depth + 1, node.path, isOpen, out);
    for (const file of node.files) {
      out.push({
        kind: "file",
        path: file.path,
        name: file.name,
        depth: depth + 1,
        parent: node.path,
        open: false,
      });
    }
  }
}

function flatRows(files: readonly TreeFile[]): LibraryRow[] {
  return files.map((file) => ({
    kind: "file",
    path: file.path,
    name: file.name,
    depth: 0,
    parent: null,
    open: false,
  }));
}

function limited(rows: LibraryRow[], soundCount: number): LibraryView {
  const capped = rows.length > MAX_ROWS;
  return {
    rows: capped ? rows.slice(0, MAX_ROWS) : rows,
    total: rows.length,
    capped,
    soundCount,
  };
}

/**
 * The rows of the panel. The stored favourites and recents are only read:
 * a path the library no longer holds is left out of the rows, never removed.
 */
export function libraryView(input: LibraryViewInput): LibraryView {
  const { source, mode, tagIds, order, tagIdsOf, tagTextOf } = input;
  const needle = input.query.trim().toLowerCase();
  const tree = buildTree(source, order);

  if (mode === "all") {
    const tagged = keepTagged(tree, tagIds, tagIdsOf);
    const filtered = filterTree(tagged, input.query, (file) =>
      tagTextOf(file.path),
    );
    const everythingOpen = needle !== "" || tagIds.length > 0;
    const opened = everythingOpen
      ? new Set(folderPaths(filtered))
      : input.openFolders;
    const rows: LibraryRow[] = [];
    flatten(filtered, 0, null, (path) => opened.has(path), rows);
    return limited(rows, treeFiles(filtered).length);
  }

  const known = new Map<string, TreeFile>();
  for (const file of treeFiles(tree)) known.set(file.path, file);
  const stored = mode === "favorites" ? input.favorites : input.recents;
  const files: TreeFile[] = [];
  for (const path of stored) {
    const file = known.get(path);
    if (!file || files.some((entry) => entry.path === path)) continue;
    if (!hasEveryTag(path, tagIds, tagIdsOf)) continue;
    if (
      needle !== "" &&
      !file.name.toLowerCase().includes(needle) &&
      !tagTextOf(path).toLowerCase().includes(needle)
    ) {
      continue;
    }
    files.push(file);
  }
  const shown = mode === "favorites" ? sortFiles(files, order) : files;
  return limited(flatRows(shown), shown.length);
}
