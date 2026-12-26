import { describe, expect, it } from 'vitest';
import { RescanFilterConfig, VaultChange, shouldRescanForChange } from '../util/rescanFilter';

const vault: RescanFilterConfig = {
  location: 'vault',
  rootFolder: 'Soundbar',
  legacyFolders: ['TTRPG Sounds'],
  extensions: ['mp3', 'ogg', 'wav', 'm4a', 'flac'],
};

function change(
  kind: VaultChange['kind'],
  path: string,
  extra: Partial<VaultChange> = {},
): VaultChange {
  return { kind, path, isFolder: false, ...extra };
}

describe('shouldRescanForChange (vault, root folder)', () => {
  it.each([
    ['create', 'Soundbar/Ambience/rain.mp3'],
    ['delete', 'Soundbar/Ambience/rain.OGG'],
    ['create', 'Soundbar/deep/er/than/usual/x.flac'],
    ['create', 'Elsewhere/rain.mp3'],
  ] as const)('keeps audio %s %s', (kind, path) => {
    expect(shouldRescanForChange(change(kind, path), vault)).toBe(true);
  });

  it('ignores audio content modification', () => {
    expect(shouldRescanForChange(change('modify', 'Soundbar/a/rain.mp3'), vault)).toBe(false);
  });

  it.each(['Notes/daily.md', 'Soundbar/readme.md', 'Journal/2026-12-17.md', 'Attachments/doc.pdf'])(
    'ignores unrelated file %s',
    (path) => {
      for (const kind of ['create', 'delete', 'modify'] as const) {
        expect(shouldRescanForChange(change(kind, path), vault)).toBe(false);
      }
    },
  );

  it('keeps JSON playlists under the root, including modify', () => {
    expect(
      shouldRescanForChange(change('modify', 'Soundbar/Battle/boss.playlist.json'), vault),
    ).toBe(true);
    expect(
      shouldRescanForChange(change('create', 'Soundbar/Battle/BOSS.PLAYLIST.JSON'), vault),
    ).toBe(true);
  });

  it('ignores JSON playlists outside the root and plain json files', () => {
    expect(shouldRescanForChange(change('modify', 'Other/boss.playlist.json'), vault)).toBe(false);
    expect(shouldRescanForChange(change('modify', 'Soundbar/data.json'), vault)).toBe(false);
  });

  it.each(['png', 'jpg', 'JPEG', 'webp', 'gif'])('keeps image .%s anywhere (covers)', (ext) => {
    expect(shouldRescanForChange(change('create', `Soundbar/Battle/cover.${ext}`), vault)).toBe(
      true,
    );
    expect(shouldRescanForChange(change('modify', `Attachments/cover.${ext}`), vault)).toBe(true);
  });

  it('keeps folders linked to the root in both directions', () => {
    const f = (p: string, kind: VaultChange['kind'] = 'create') =>
      shouldRescanForChange(change(kind, p, { isFolder: true }), vault);
    expect(f('Soundbar')).toBe(true);
    expect(f('Soundbar/New')).toBe(true);
    expect(f('Soundbar/New/Deep')).toBe(true);
    expect(f('Soundbar', 'delete')).toBe(true);
    expect(f('Notes')).toBe(false);
    expect(f('SoundbarOther')).toBe(false);
  });

  it('treats the ancestor of a nested root as related', () => {
    const nested = { ...vault, rootFolder: 'Audio/Soundbar' };
    expect(shouldRescanForChange(change('delete', 'Audio', { isFolder: true }), nested)).toBe(true);
    expect(shouldRescanForChange(change('create', 'Audio/Other', { isFolder: true }), nested)).toBe(
      false,
    );
  });

  it('does not confuse a similarly named sibling folder', () => {
    expect(shouldRescanForChange(change('create', 'Soundbar2/a.playlist.json'), vault)).toBe(false);
  });

  it('normalises trailing slashes and backslashes', () => {
    const cfg = { ...vault, rootFolder: 'Soundbar/' };
    expect(shouldRescanForChange(change('create', 'Soundbar\\Sub\\a.playlist.json'), cfg)).toBe(
      true,
    );
  });
});

describe('shouldRescanForChange (rename)', () => {
  it('rescans when a file leaves the library', () => {
    expect(
      shouldRescanForChange(
        change('rename', 'Notes/rain.txt', { oldPath: 'Soundbar/rain.mp3' }),
        vault,
      ),
    ).toBe(true);
  });

  it('rescans when a file enters the library', () => {
    expect(
      shouldRescanForChange(
        change('rename', 'Soundbar/rain.mp3', { oldPath: 'Notes/rain.txt' }),
        vault,
      ),
    ).toBe(true);
  });

  it('rescans when a folder is renamed out of the root', () => {
    expect(
      shouldRescanForChange(
        change('rename', 'Archive/Ambience', { oldPath: 'Soundbar/Ambience', isFolder: true }),
        vault,
      ),
    ).toBe(true);
  });

  it('ignores renames of unrelated notes', () => {
    expect(
      shouldRescanForChange(change('rename', 'Notes/b.md', { oldPath: 'Notes/a.md' }), vault),
    ).toBe(false);
  });
});

describe('shouldRescanForChange (thumbnail folder)', () => {
  const cfg = { ...vault, thumbnailFolder: 'Thumbs' };

  it('keeps the thumbnail folder even outside the root', () => {
    expect(shouldRescanForChange(change('create', 'Thumbs', { isFolder: true }), cfg)).toBe(true);
    expect(shouldRescanForChange(change('create', 'Thumbs/battle.png'), cfg)).toBe(true);
  });

  it('ignores the thumbnail folder when it is not configured', () => {
    expect(shouldRescanForChange(change('create', 'Thumbs', { isFolder: true }), vault)).toBe(
      false,
    );
  });
});

describe('shouldRescanForChange (legacy folders)', () => {
  const legacy: RescanFilterConfig = {
    ...vault,
    rootFolder: '',
    legacyFolders: ['Sounds A', 'Sounds B/Sub'],
  };

  it('uses the legacy folders when the root is empty', () => {
    expect(shouldRescanForChange(change('create', 'Sounds A/x', { isFolder: true }), legacy)).toBe(
      true,
    );
    expect(shouldRescanForChange(change('create', 'Sounds B', { isFolder: true }), legacy)).toBe(
      true,
    );
    expect(shouldRescanForChange(change('create', 'Soundbar/x', { isFolder: true }), legacy)).toBe(
      false,
    );
  });

  it('keeps JSON playlists only under a legacy folder', () => {
    expect(shouldRescanForChange(change('modify', 'Sounds A/a.playlist.json'), legacy)).toBe(true);
    expect(shouldRescanForChange(change('modify', 'Soundbar/a.playlist.json'), legacy)).toBe(false);
  });

  it('reflects settings changes between two events', () => {
    expect(shouldRescanForChange(change('modify', 'Soundbar/a.playlist.json'), vault)).toBe(true);
    expect(shouldRescanForChange(change('modify', 'Soundbar/a.playlist.json'), legacy)).toBe(false);
  });
});

describe('shouldRescanForChange (external mode)', () => {
  const external: RescanFilterConfig = { ...vault, location: 'external' };

  it('ignores vault audio, folders and JSON events', () => {
    expect(shouldRescanForChange(change('create', 'Soundbar/rain.mp3'), external)).toBe(false);
    expect(shouldRescanForChange(change('create', 'Soundbar', { isFolder: true }), external)).toBe(
      false,
    );
    expect(shouldRescanForChange(change('modify', 'Soundbar/a.playlist.json'), external)).toBe(
      false,
    );
  });

  it('keeps vault images, which can be JSON playlist covers', () => {
    expect(shouldRescanForChange(change('create', 'Covers/boss.png'), external)).toBe(true);
  });
});

describe('shouldRescanForChange (extensions)', () => {
  it('honours a custom extension list, with or without a dot', () => {
    const cfg = { ...vault, extensions: ['.AAC'] };
    expect(shouldRescanForChange(change('create', 'Soundbar/x.aac'), cfg)).toBe(true);
    expect(shouldRescanForChange(change('create', 'Soundbar/x.mp3'), cfg)).toBe(false);
  });
});
