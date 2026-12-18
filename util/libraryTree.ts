/**
 * Pure folder tree of the sidebar: built from the library model, sorted by file
 * name and filtered by a search text. No DOM, no Obsidian import.
 */

export interface TreeFile {
  path: string;
  name: string;
}

export interface TreePlaylist {
  path: string;
  name: string;
  kind: "folder" | "json";
  tracks: TreeFile[];
}

export interface TreeSource {
  topFolders: string[];
  byFolder: Record<string, { files: TreeFile[]; playlists: TreePlaylist[] }>;
}

export interface FolderNode {
  path: string;
  name: string;
  files: TreeFile[];
  children: FolderNode[];
}

export type SortOrder = "asc" | "desc";

function lastSegment(path: string): string {
  const parts = path.split("/").filter((part) => part.length > 0);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

/** Sorts by file name, numbers compared as numbers ("2" before "10"). */
export function sortFiles(files: readonly TreeFile[], order: SortOrder): TreeFile[] {
  const sign = order === "asc" ? 1 : -1;
  return [...files].sort(
    (a, b) =>
      sign * a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
  );
}

/**
 * One node per top folder. Sub folders are nested folders; JSON playlists are
 * hidden. Folders keep the order of `topFolders`; sub folders sort by name in the
 * same direction as the files.
 */
export function buildTree(source: TreeSource, order: SortOrder): FolderNode[] {
  return source.topFolders.map((folder) => {
    const content = source.byFolder[folder];
    const subFolders = (content?.playlists ?? [])
      .filter((playlist) => playlist.kind === "folder")
      .sort(
        (a, b) =>
          (order === "asc" ? 1 : -1) *
          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
      )
      .map(
        (playlist): FolderNode => ({
          path: playlist.path,
          name: playlist.name,
          files: sortFiles(playlist.tracks, order),
          children: [],
        }),
      );
    return {
      path: folder,
      name: lastSegment(folder),
      files: sortFiles(content?.files ?? [], order),
      children: subFolders,
    };
  });
}

function matches(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle);
}

type ExtraText = (file: TreeFile) => string;

function filterNode(node: FolderNode, needle: string, extra?: ExtraText): FolderNode | null {
  const children = node.children
    .map((child) => filterNode(child, needle, extra))
    .filter((child): child is FolderNode => child !== null);
  const matchingFiles = node.files.filter(
    (file) => matches(file.name, needle) || (extra !== undefined && matches(extra(file), needle)),
  );
  const nameMatches = matches(node.name, needle);

  if (matchingFiles.length > 0) return { ...node, files: matchingFiles, children };
  if (nameMatches) {
    // The folder matches by its own name alone: keep it whole, unless a nested
    // folder has matching sounds, which are then the ones to show.
    return children.length > 0 ? { ...node, children } : node;
  }
  return children.length > 0 ? { ...node, files: [], children } : null;
}

/**
 * Filters the tree by file name or folder name (case insensitive).
 * Matching sounds come first: a folder with matching sounds shows only those
 * sounds. A folder that matches by its own name alone is shown in full.
 * `extraText` adds text a sound is found by, such as the names of its tags.
 */
export function filterTree(
  tree: readonly FolderNode[],
  query: string,
  extraText?: ExtraText,
): FolderNode[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [...tree];
  return tree
    .map((node) => filterNode(node, needle, extraText))
    .filter((node): node is FolderNode => node !== null);
}

/** Paths of every folder of a tree, to open them all while a search is active. */
export function folderPaths(tree: readonly FolderNode[]): string[] {
  return tree.flatMap((node) => [node.path, ...folderPaths(node.children)]);
}

/** Every sound of the tree, folder by folder (used by lists that are not nested). */
export function treeFiles(tree: readonly FolderNode[]): TreeFile[] {
  return tree.flatMap((node) => [...node.files, ...treeFiles(node.children)]);
}
