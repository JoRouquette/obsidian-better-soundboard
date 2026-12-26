import type { LibraryModel } from './fileDiscovery';
import type { LibraryFile } from './externalFiles';

/**
 * Every sound the soundboard can start, by path: the files of each top folder and the tracks
 * of its folder playlists. A root file or a track of a JSON playlist is not in it.
 */
export function indexLibrary(library: LibraryModel | undefined): Map<string, LibraryFile> {
  const files = new Map<string, LibraryFile>();
  if (!library) return files;
  for (const folder of library.topFolders) {
    const content = library.byFolder[folder];
    if (!content) continue;
    for (const file of content.files) files.set(file.path, file);
    for (const playlist of content.playlists) {
      if (playlist.kind !== 'folder') continue;
      for (const file of playlist.tracks) files.set(file.path, file);
    }
  }
  return files;
}
