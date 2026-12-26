import { describe, expect, it } from 'vitest';
import {
  SIDEBAR_TABS,
  matchesSearch,
  parseSidebarTab,
  sidebarTabAfterKey,
  splitMixRows,
} from '../util/sidebarTabs';

describe('onglets de la sidebar', () => {
  it("sont dans l'ordre de la barre d'onglets", () => {
    expect(SIDEBAR_TABS).toEqual(['folders', 'favorites', 'scenes', 'recents']);
  });

  it("relisent l'onglet enregistré", () => {
    expect(parseSidebarTab('scenes')).toBe('scenes');
  });

  it.each([undefined, null, 3, '', 'playlists', ['scenes']])(
    'reviennent aux dossiers pour un état inconnu (%s)',
    (raw) => {
      expect(parseSidebarTab(raw)).toBe('folders');
    },
  );

  it('se parcourent au clavier, en boucle', () => {
    expect(sidebarTabAfterKey('folders', 'ArrowRight')).toBe('favorites');
    expect(sidebarTabAfterKey('folders', 'ArrowLeft')).toBe('recents');
    expect(sidebarTabAfterKey('recents', 'ArrowRight')).toBe('folders');
    expect(sidebarTabAfterKey('scenes', 'Home')).toBe('folders');
    expect(sidebarTabAfterKey('folders', 'End')).toBe('recents');
    expect(sidebarTabAfterKey('folders', 'a')).toBeNull();
  });
});

describe('recherche dans les favoris, les scènes et les récents', () => {
  it('garde tout sans texte cherché', () => {
    expect(matchesSearch('  ', 'Village theme')).toBe(true);
  });

  it('trouve par le nom ou par un tag, sans tenir compte de la casse', () => {
    expect(matchesSearch('VILL', 'village-theme')).toBe(true);
    expect(matchesSearch('forêt', 'loup', ['Forêt', 'Nuit'])).toBe(true);
    expect(matchesSearch('mer', 'loup', ['Forêt'])).toBe(false);
  });
});

describe('mixage', () => {
  it('garde les bandes de base visibles et replie le reste', () => {
    const rows = [
      { kind: 'band' as const, id: 'music' },
      { kind: 'band' as const, id: 'ambience' },
      { kind: 'band' as const, id: 'effect' },
      { kind: 'band' as const, id: 'mine' },
      { kind: 'tag' as const, id: 'music' },
    ];
    const { main, more } = splitMixRows(rows, ['music', 'ambience', 'effect']);
    expect(main.map((row) => row.id)).toEqual(['music', 'ambience', 'effect']);
    expect(more).toEqual([rows[3], rows[4]]);
  });
});
