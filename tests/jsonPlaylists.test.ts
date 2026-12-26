import { describe, expect, it } from 'vitest';
import {
  JSON_PLAYLIST_FORMAT,
  JSON_PLAYLIST_SUFFIX,
  JSON_PLAYLIST_VERSION,
  createJsonPlaylistDocument,
  getJsonPlaylistBaseName,
  isJsonPlaylistFileName,
  normalizeJsonPlaylistTrackPath,
  parseJsonPlaylistDocument,
  stringifyJsonPlaylistDocument,
  toJsonPlaylistFileName,
} from '../util/jsonPlaylists';

const valid = (extra: Record<string, unknown> = {}): string =>
  JSON.stringify({
    format: JSON_PLAYLIST_FORMAT,
    version: JSON_PLAYLIST_VERSION,
    name: 'Battle',
    tracks: ['Music\\Fight.ogg', '/Music/Boss.ogg'],
    ...extra,
  });

describe('noms de fichier des playlists JSON', () => {
  it('reconnaît le suffixe sans tenir compte de la casse', () => {
    expect(isJsonPlaylistFileName('Battle.playlist.json')).toBe(true);
    expect(isJsonPlaylistFileName('Battle.PLAYLIST.JSON')).toBe(true);
    expect(isJsonPlaylistFileName('Battle.json')).toBe(false);
  });

  it('retire le suffixe pour le nom de base', () => {
    expect(getJsonPlaylistBaseName(`Battle${JSON_PLAYLIST_SUFFIX}`)).toBe('Battle');
    expect(getJsonPlaylistBaseName('Battle.ogg')).toBe('Battle.ogg');
  });

  it('remplace les caractères interdits et compacte les espaces', () => {
    expect(toJsonPlaylistFileName('  Boss: "Phase  2"?  ')).toBe(
      `Boss- -Phase 2--${JSON_PLAYLIST_SUFFIX}`,
    );
  });

  it('refuse un nom vide', () => {
    expect(() => toJsonPlaylistFileName('   ')).toThrow('A playlist name is required.');
  });
});

describe('chemins de pistes', () => {
  it('normalise les antislashs et retire le slash initial', () => {
    expect(normalizeJsonPlaylistTrackPath('\\Music\\a.ogg')).toBe('Music/a.ogg');
  });

  it('refuse les chemins vides ou qui remontent', () => {
    expect(() => normalizeJsonPlaylistTrackPath('  ')).toThrow();
    expect(() => normalizeJsonPlaylistTrackPath('../secret.ogg')).toThrow(/"\.\."/);
    expect(() => normalizeJsonPlaylistTrackPath('a/../b.ogg')).toThrow(/"\.\."/);
  });
});

describe('parseJsonPlaylistDocument', () => {
  it('lit un document valide et normalise les pistes', () => {
    const doc = parseJsonPlaylistDocument(valid({ cover: '\\img\\c.png' }));
    expect(doc.name).toBe('Battle');
    expect(doc.tracks).toEqual(['Music/Fight.ogg', 'Music/Boss.ogg']);
    expect(doc.cover).toBe('img/c.png');
  });

  it('omet la couverture absente', () => {
    expect(parseJsonPlaylistDocument(valid())).not.toHaveProperty('cover');
  });

  it.each([
    ['JSON invalide', '{', /Invalid JSON/],
    ['tableau', '[]', /must contain a JSON object/],
    ['mauvais format', valid({ format: 'x' }), /format/],
    ['version non gérée', valid({ version: 2 }), /unsupported playlist version/],
    ['nom vide', valid({ name: '  ' }), /non-empty "name"/],
    ['pistes absentes', valid({ tracks: 'a' }), /"tracks" array/],
    ['piste non textuelle', valid({ tracks: [1] }), /track 1 must be a string/],
    ['couverture non textuelle', valid({ cover: 3 }), /"cover" must be a string/],
  ])('rejette %s', (_label, text, message) => {
    expect(() => parseJsonPlaylistDocument(text)).toThrow(message);
  });
});

describe('création et sérialisation', () => {
  it('crée un document, retire les espaces et normalise', () => {
    const doc = createJsonPlaylistDocument(' Calm ', ['\\a\\b.ogg'], ' c.png ');
    expect(doc).toEqual({
      format: JSON_PLAYLIST_FORMAT,
      version: JSON_PLAYLIST_VERSION,
      name: 'Calm',
      tracks: ['a/b.ogg'],
      cover: 'c.png',
    });
  });

  it('refuse un nom vide', () => {
    expect(() => createJsonPlaylistDocument('  ', [])).toThrow();
  });

  it("fait l'aller-retour texte ↔ document", () => {
    const doc = createJsonPlaylistDocument('Calm', ['a.ogg', 'b/c.ogg']);
    const text = stringifyJsonPlaylistDocument(doc);
    expect(text.endsWith('\n')).toBe(true);
    expect(parseJsonPlaylistDocument(text)).toEqual(doc);
  });
});
