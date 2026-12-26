import { describe, expect, it } from 'vitest';
import {
  buildTree,
  filterTree,
  folderPaths,
  sortFiles,
  treeFiles,
  type TreeFile,
  type TreeSource,
} from '../util/libraryTree';

function f(path: string): TreeFile {
  return { path, name: path.split('/').pop() ?? path };
}

const source: TreeSource = {
  topFolders: ['Sounds/Battle', 'Sounds/Tavern'],
  byFolder: {
    'Sounds/Battle': {
      files: [f('Sounds/Battle/sword.mp3'), f('Sounds/Battle/Arrow.mp3')],
      playlists: [
        {
          path: 'Sounds/Battle/Dragons',
          name: 'Dragons',
          kind: 'folder',
          tracks: [f('Sounds/Battle/Dragons/roar.mp3')],
        },
        {
          path: 'Sounds/Battle/list.json',
          name: 'list',
          kind: 'json',
          tracks: [f('Sounds/Battle/Arrow.mp3')],
        },
      ],
    },
    'Sounds/Tavern': {
      files: [f('Sounds/Tavern/10.mp3'), f('Sounds/Tavern/2.mp3')],
      playlists: [],
    },
  },
};

describe('libraryTree', () => {
  it('sorts by file name, numbers as numbers, in both directions', () => {
    const files = [f('a/10.mp3'), f('a/2.mp3'), f('a/B.mp3')];
    expect(sortFiles(files, 'asc').map((x) => x.name)).toEqual(['2.mp3', '10.mp3', 'B.mp3']);
    expect(sortFiles(files, 'desc').map((x) => x.name)).toEqual(['B.mp3', '10.mp3', '2.mp3']);
  });

  it('builds one node per top folder with nested folders and no JSON playlist', () => {
    const tree = buildTree(source, 'asc');
    expect(tree.map((n) => n.name)).toEqual(['Battle', 'Tavern']);
    expect(tree[0].files.map((x) => x.name)).toEqual(['Arrow.mp3', 'sword.mp3']);
    expect(tree[0].children.map((n) => n.name)).toEqual(['Dragons']);
    expect(tree[1].files.map((x) => x.name)).toEqual(['2.mp3', '10.mp3']);
  });

  it('tolerates a top folder without content', () => {
    const tree = buildTree({ topFolders: ['X'], byFolder: {} }, 'asc');
    expect(tree).toEqual([{ path: 'X', name: 'X', files: [], children: [] }]);
  });

  it('returns the whole tree for an empty or blank query', () => {
    const tree = buildTree(source, 'asc');
    expect(filterTree(tree, '')).toEqual(tree);
    expect(filterTree(tree, '   ')).toEqual(tree);
  });

  it('shows only the matching sounds, ignoring case', () => {
    const result = filterTree(buildTree(source, 'asc'), 'SWORD');
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Battle');
    expect(result[0].files.map((x) => x.name)).toEqual(['sword.mp3']);
    expect(result[0].children).toEqual([]);
  });

  it('shows a whole folder when only its name matches', () => {
    const result = filterTree(buildTree(source, 'asc'), 'tavern');
    expect(result).toHaveLength(1);
    expect(result[0].files.map((x) => x.name)).toEqual(['2.mp3', '10.mp3']);
  });

  it('puts sounds before the folder name when both match', () => {
    const tree = buildTree(
      {
        topFolders: ['Battle'],
        byFolder: {
          Battle: { files: [f('Battle/battle-cry.mp3'), f('Battle/horn.mp3')], playlists: [] },
        },
      },
      'asc',
    );
    const result = filterTree(tree, 'battle');
    expect(result[0].files.map((x) => x.name)).toEqual(['battle-cry.mp3']);
  });

  it('keeps a parent folder that holds a matching nested sound', () => {
    const result = filterTree(buildTree(source, 'asc'), 'roar');
    expect(result[0].files).toEqual([]);
    expect(result[0].children[0].files.map((x) => x.name)).toEqual(['roar.mp3']);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterTree(buildTree(source, 'asc'), 'zzz')).toEqual([]);
  });

  it('lists every folder path, nested ones included', () => {
    expect(folderPaths(buildTree(source, 'asc'))).toEqual([
      'Sounds/Battle',
      'Sounds/Battle/Dragons',
      'Sounds/Tavern',
    ]);
  });

  it('sorts sub folders in the direction of the sort', () => {
    const withTwo: TreeSource = {
      topFolders: ['T'],
      byFolder: {
        T: {
          files: [],
          playlists: [
            { path: 'T/A', name: 'A', kind: 'folder', tracks: [] },
            { path: 'T/B', name: 'B', kind: 'folder', tracks: [] },
          ],
        },
      },
    };
    expect(buildTree(withTwo, 'asc')[0].children.map((n) => n.name)).toEqual(['A', 'B']);
    expect(buildTree(withTwo, 'desc')[0].children.map((n) => n.name)).toEqual(['B', 'A']);
  });

  it('keeps all sounds of a folder that matches by name when a nested folder matches too', () => {
    const tree = buildTree(
      {
        topFolders: ['Tavern'],
        byFolder: {
          Tavern: {
            files: [f('Tavern/door.mp3')],
            playlists: [
              {
                path: 'Tavern/Brawl',
                name: 'Tavern Brawl',
                kind: 'folder',
                tracks: [f('Tavern/Brawl/punch.mp3')],
              },
            ],
          },
        },
      },
      'asc',
    );
    const result = filterTree(tree, 'tavern');
    expect(result[0].files.map((x) => x.name)).toEqual(['door.mp3']);
    expect(result[0].children[0].files.map((x) => x.name)).toEqual(['punch.mp3']);
  });
});

describe('treeFiles', () => {
  it('lists every sound of the tree, nested folders included', () => {
    const paths = treeFiles(buildTree(source, 'asc')).map((file) => file.path);
    expect(paths).toContain('Sounds/Battle/sword.mp3');
    expect(paths).toContain('Sounds/Battle/Arrow.mp3');
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('is empty for an empty tree', () => {
    expect(treeFiles([])).toEqual([]);
  });
});

describe('filterTree with extra text', () => {
  const tree = buildTree(source, 'asc');
  const tags = (file: TreeFile) => (file.path.endsWith('sword.mp3') ? 'Fight Metal' : '');

  it('finds a sound by the extra text, case insensitive', () => {
    const out = filterTree(tree, 'metal', tags);
    expect(treeFiles(out).map((file) => file.path)).toEqual(['Sounds/Battle/sword.mp3']);
  });

  it('still finds a sound by its name', () => {
    const out = filterTree(tree, 'arrow', tags);
    expect(treeFiles(out).map((file) => file.name)).toEqual(['Arrow.mp3']);
  });

  it('finds nothing when neither the name nor the extra text matches', () => {
    expect(filterTree(tree, 'zzz', tags)).toEqual([]);
  });

  it('is the same as the plain search without extra text', () => {
    expect(filterTree(tree, 'arrow')).toEqual(filterTree(tree, 'arrow', undefined));
  });
});
