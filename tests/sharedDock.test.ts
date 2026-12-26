import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { makeViews, row } from './helpers/sidebarHarness';

/**
 * Plusieurs vues du soundboard ouvertes en même temps montrent le même dock : le plugin en
 * détient un seul et chaque vue s'y abonne. Écrit avant le correctif du lot 1b : sur 3.1.2 chaque
 * vue avait son dock, une scène lancée depuis la première n'apparaissait pas dans la seconde.
 * Ces tests couvrent le contrôleur ; le câblage de main.ts et de SidebarView n'est pas testé.
 */
const RAIN = 'Sounds/rain.mp3';
const WIND = 'Sounds/wind.mp3';

describe('two views open on the same soundboard', () => {
  it('both draw the rows of a scene launched once', async () => {
    const { plugin, views } = makeViews([RAIN, WIND], 2);
    await views[0]?.dock.launchScene({ id: 's1', name: 'Storm', paths: [RAIN, WIND] });
    const rows = [row(RAIN, 'playing'), row(WIND, 'playing')];
    expect(views[0]?.seen.rows).toEqual(rows);
    expect(views[1]?.seen.rows).toEqual(rows);
    expect(plugin.engine.callsOf('play')).toHaveLength(2);
  });

  it('both draw the dock again when a sound starts', async () => {
    const { views } = makeViews([RAIN], 2);
    await views[1]?.dock.pickPath(RAIN);
    expect(views[0]?.redraws.count).toBeGreaterThan(0);
    expect(views[1]?.redraws.count).toBeGreaterThan(0);
  });

  it('start a music once, whichever view asks for it', async () => {
    const { plugin, views } = makeViews([RAIN], 2);
    plugin.categories.set(RAIN, 'music');
    await views[0]?.dock.pickPath(RAIN);
    expect(views[1]?.dock.isGreyedOut(RAIN)).toBe(true);
    expect(await views[1]?.dock.pickPath(RAIN)).toBe(false);
    expect(plugin.engine.callsOf('play')).toHaveLength(1);
  });

  it('follow a rename once', () => {
    const { plugin, views } = makeViews([RAIN], 2);
    if (views[0]) views[0].dock.dock = [row(RAIN, 'stopped')];
    views[0]?.dock.renameDockPath('Sounds', 'Music', true);
    expect(views[1]?.seen.rows.map((entry) => entry.path)).toEqual(['Music/rain.mp3']);
    expect(plugin.savedDocks).toHaveLength(1);
  });

  it('a closed view stops drawing, the other keeps going', async () => {
    const { views } = makeViews([RAIN], 2);
    views[0]?.close();
    await views[1]?.dock.pickPath(RAIN);
    expect(views[0]?.redraws.count).toBe(0);
    expect(views[1]?.redraws.count).toBeGreaterThan(0);
  });

  it('a view that opens later and adopts a running sound tells the others', () => {
    const { plugin, views } = makeViews([RAIN], 2);
    plugin.engine.playingPaths = [RAIN];
    views[0]?.dock.adoptRunning();
    expect(views[1]?.seen.rows.map((entry) => entry.path)).toEqual([RAIN]);
  });

  it('a view that fails to draw does not keep the other one or the sound waiting', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { plugin, views } = makeViews([RAIN], 2);
    views[0]?.close();
    views[1]?.dock.subscribe(() => {
      throw new Error('detached DOM');
    });
    await views[1]?.dock.pickPath(RAIN);
    expect(plugin.engine.callsOf('play')).toHaveLength(1);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('restores the saved rows once, when the library is known, and tells every view', () => {
    const { plugin, views } = makeViews([RAIN], 2, false);
    plugin.collections.dockPaths = [RAIN];
    views[0]?.dock.restoreDock();
    expect(views[1]?.seen.rows.map((entry) => entry.path)).toEqual([RAIN]);
    const drawn = views[1]?.redraws.count;
    views[0]?.dock.restoreDock();
    expect(views[1]?.redraws.count).toBe(drawn);
  });

  it('does not restore before the library is known', () => {
    const { plugin, views } = makeViews([], 1, false);
    plugin.collections.dockPaths = [RAIN];
    views[0]?.dock.restoreDock();
    expect(views[0]?.dock.dock).toEqual([]);
    expect(views[0]?.dock.dockRestored).toBe(false);
  });
});

/** Les tests ci-dessus portent sur le contrôleur : ce garde-fou vérifie le câblage par le source. */
describe('the dock is created by the plugin only', () => {
  const source = (name: string): string =>
    readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

  it('main.ts builds the one controller', () => {
    expect(source('main.ts').match(/new DockController\(/g)).toHaveLength(1);
  });

  it('restores the saved rows after the ambience migration, so they read its loop and volume', () => {
    const main = source('main.ts');
    const migrate = main.indexOf('this.migrateLegacyAmbience();');
    const restore = main.indexOf('this.dockController.restore();');
    expect(migrate).toBeGreaterThan(-1);
    expect(restore).toBeGreaterThan(migrate);
    expect(main.match(/dockController\.restore\(\)/g)).toHaveLength(1);
  });

  it('the views only read it from the plugin', () => {
    const view = source('ui/sidebar/SidebarView.ts');
    expect(view).not.toContain('new DockController(');
    expect(view).toContain('plugin.dockController');
  });
});
