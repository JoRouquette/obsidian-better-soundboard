import { IMG_EXTS } from './fileDiscovery';

/**
 * Decides whether a vault event can change the sound library.
 * Pure module: no Obsidian API, so it is unit-tested without the app.
 */

export type VaultChangeKind = 'create' | 'delete' | 'modify' | 'rename';

export interface VaultChange {
  kind: VaultChangeKind;
  path: string;
  /** Previous path, for `rename` events. */
  oldPath?: string;
  isFolder: boolean;
}

export interface RescanFilterConfig {
  location: 'vault' | 'external';
  rootFolder: string;
  /** Legacy folders, only used when `rootFolder` is empty (mirrors `buildLibrary`). */
  legacyFolders: string[];
  extensions: string[];
  thumbnailFolder?: string;
}

const JSON_PLAYLIST_SUFFIX = '.playlist.json';

export function normalizeVaultPath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  if (dot < 0 || dot === name.length - 1) return '';
  return name.slice(dot + 1).toLowerCase();
}

function isUnder(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/** A folder is related to a root when it is inside it or one of its ancestors. */
function isRelated(path: string, folder: string): boolean {
  return isUnder(path, folder) || isUnder(folder, path);
}

function getRoots(config: RescanFilterConfig): string[] {
  // Same condition as buildLibrary: the root is chosen on its trimmed value.
  const root = normalizeVaultPath((config.rootFolder ?? '').trim());
  if (root) return [root];
  return (config.legacyFolders ?? []).map(normalizeVaultPath).filter(Boolean);
}

function pathAffectsLibrary(
  path: string,
  isFolder: boolean,
  kind: VaultChangeKind,
  config: RescanFilterConfig,
): boolean {
  const p = normalizeVaultPath(path);
  if (!p) return false;

  const ext = extensionOf(p);
  const isImage = IMG_EXTS.includes(ext);

  // Images can be JSON playlist covers anywhere in the vault (even unresolved
  // paths that become valid later), so any image event is relevant.
  if (config.location === 'external') {
    return !isFolder && isImage;
  }

  const roots = getRoots(config);
  const thumbs = normalizeVaultPath(config.thumbnailFolder ?? '');

  if (isFolder) {
    if (roots.some((r) => isRelated(p, r))) return true;
    return !!thumbs && isRelated(p, thumbs);
  }

  if (isImage) return true;

  if (p.toLowerCase().endsWith(JSON_PLAYLIST_SUFFIX)) {
    return roots.some((r) => isUnder(p, r));
  }

  // Content changes of an audio file never change the library structure.
  if (kind === 'modify') return false;

  const exts = (config.extensions ?? []).map((e) => e.toLowerCase().replace(/^\./, ''));
  return exts.includes(ext);
}

/**
 * True when the event may change what `buildLibrary` returns. For renames both
 * the old and the new path are checked (a file can leave or enter the library).
 */
export function shouldRescanForChange(change: VaultChange, config: RescanFilterConfig): boolean {
  if (pathAffectsLibrary(change.path, change.isFolder, change.kind, config)) {
    return true;
  }
  if (change.kind === 'rename' && change.oldPath) {
    return pathAffectsLibrary(change.oldPath, change.isFolder, change.kind, config);
  }
  return false;
}
