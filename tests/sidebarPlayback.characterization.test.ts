import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Notice } from './stubs/obsidian';
import { makeHarness, row } from './helpers/sidebarHarness';

/**
 * Caractérisation de la lecture pilotée par la sidebar (3.1.1) : ce test enregistre ce que
 * le code fait aujourd'hui, pas ce qu'il devrait faire. Un écart constaté plus tard va dans
 * les questions de comportement du chantier ; aucune assertion ne se corrige pour suivre le code.
 */
const RAIN = 'Sounds/rain.mp3';
const WIND = 'Sounds/wind.mp3';
const LAKE = 'Sounds/lake.mp3';

let errors: MockInstance<typeof console.error>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  errors.mockRestore();
});

describe('a click on a sound', () => {
  it('adds a playing row and starts the sound with its saved settings', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.volumes.set(RAIN, 0.5);
    h.plugin.loops.set(RAIN, true);

    expect(await h.view.pickPath(RAIN)).toBe(true);

    expect(h.view.dock).toEqual([row(RAIN, 'playing', { loop: true, volume: 0.5 })]);
    expect(h.engine.callsOf('play')).toEqual([[RAIN, { volume: 0.5, loop: true, fadeInMs: 1000 }]]);
    expect(h.plugin.prepared).toEqual([[RAIN, false, false]]);
    expect(h.plugin.replaced).toEqual([RAIN]);
    expect(h.plugin.recorded).toEqual([[RAIN, true]]);
  });

  it('draws the dock before it saves it', async () => {
    const h = makeHarness([RAIN]);
    await h.view.pickPath(RAIN);
    expect(h.plugin.events.slice(0, 2)).toEqual(['redraw', 'save']);
  });

  it('does not move the list when the click comes from the shortcuts', async () => {
    const h = makeHarness([RAIN]);
    await h.view.pickPath(RAIN, true);
    expect(h.plugin.recorded).toEqual([[RAIN, false]]);
  });

  it('saves the dock only once it was restored', async () => {
    const before = makeHarness([RAIN], false);
    await before.view.pickPath(RAIN);
    expect(before.plugin.savedDocks).toEqual([]);

    const after = makeHarness([RAIN], true);
    await after.view.pickPath(RAIN);
    expect(after.plugin.savedDocks.at(-1)).toEqual([RAIN]);
  });

  it('keeps the saved sounds the library does not hold when it saves', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.collections.dockPaths = ['Offline/gone.mp3'];
    await h.view.pickPath(RAIN);
    expect(h.plugin.savedDocks.at(-1)).toEqual([RAIN, 'Offline/gone.mp3']);
  });

  it('refuses a sound the library does not know', async () => {
    const h = makeHarness([RAIN]);
    expect(await h.view.pickPath('Sounds/none.mp3')).toBe(false);
    expect(h.engine.callsOf('play')).toEqual([]);
    expect(h.view.dock).toEqual([]);
  });

  it('greys out a music or an ambience that is already in the dock', async () => {
    for (const category of ['music', 'ambience'] as const) {
      const h = makeHarness([RAIN]);
      h.plugin.categories.set(RAIN, category);
      expect(await h.view.pickPath(RAIN)).toBe(true);
      expect(await h.view.pickPath(RAIN)).toBe(false);
      expect(h.engine.callsOf('play')).toHaveLength(1);
    }
  });

  it('lets an effect start again, on the same row', async () => {
    const h = makeHarness([RAIN]);
    await h.view.pickPath(RAIN);
    await h.view.pickPath(RAIN);
    expect(h.engine.callsOf('play')).toHaveLength(2);
    expect(h.view.dock).toHaveLength(1);
  });
});

describe('a sound that does not start', () => {
  it('leaves a stopped row when the plugin refuses the start', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.prepareResult = false;
    expect(await h.view.pickPath(RAIN)).toBe(false);
    expect(h.view.dock).toEqual([row(RAIN, 'stopped', { instances: 1 })]);
    expect(h.engine.callsOf('play')).toEqual([]);
    expect(h.plugin.recorded).toEqual([]);
  });

  it('says so and leaves a stopped row when the engine fails', async () => {
    const h = makeHarness([RAIN]);
    h.engine.failPlay = true;
    expect(await h.view.pickPath(RAIN)).toBe(false);
    expect(Notice.messages).toEqual(['Could not play rain.']);
    expect(h.view.dock[0]?.state).toBe('stopped');
    expect(errors).toHaveBeenCalled();
    expect(h.plugin.replaced).toEqual([]);
  });

  it('starts nothing when Stop all was pressed while the sound loaded', async () => {
    const h = makeHarness([RAIN]);
    h.engine.dropOnPlay = true;
    expect(await h.view.pickPath(RAIN)).toBe(false);
    expect(h.view.dock[0]?.state).toBe('stopped');
    expect(h.plugin.replaced).toEqual([]);
    expect(h.plugin.recorded).toEqual([]);
  });

  it('keeps the row of an effect that still plays from an earlier click', async () => {
    const h = makeHarness([RAIN]);
    h.engine.instances.set(RAIN, 1);
    h.plugin.prepareResult = false;
    await h.view.pickPath(RAIN);
    expect(h.view.dock[0]?.state).toBe('playing');
  });

  it('refuses a music that is still loading', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.categories.set(RAIN, 'music');
    h.view.starting.add(RAIN);
    expect(await h.view.pickPath(RAIN)).toBe(false);
    expect(h.engine.callsOf('play')).toEqual([]);
    expect(h.view.dock[0]?.state).toBe('stopped');
  });
});

describe('the buttons of a row', () => {
  it('pauses a playing row with the fade out', async () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'playing')];
    await h.view.toggle(RAIN);
    expect(h.engine.callsOf('pauseByFile')).toEqual([[RAIN, 300]]);
  });

  it('resumes a paused row with the fade in of the sound', async () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'paused')];
    await h.view.toggle(RAIN);
    expect(h.engine.callsOf('resumeByFile')).toEqual([[RAIN, 1000]]);
  });

  it('starts a stopped row again', async () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'stopped')];
    await h.view.toggle(RAIN);
    expect(h.engine.callsOf('play')).toHaveLength(1);
  });

  it('changes the loop of the row and of the running sound', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'playing')];
    h.view.toggleLoop(RAIN);
    expect(h.view.dock[0]?.loop).toBe(true);
    expect(h.engine.callsOf('setLoopByFile')).toEqual([[RAIN, true]]);
  });

  it('closes a row, stops its sound and saves the dock', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.view.dock = [row(RAIN, 'playing'), row(WIND, 'playing')];
    await h.view.close(RAIN);
    expect(h.view.dock.map((entry) => entry.path)).toEqual([WIND]);
    expect(h.engine.callsOf('stopByFile')).toEqual([[RAIN, 300]]);
    expect(h.plugin.savedDocks.at(-1)).toEqual([WIND]);
  });

  it('empties the dock and stops every sound it held', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.view.dock = [row(RAIN, 'playing'), row(WIND, 'paused')];
    await h.view.clearDock();
    expect(h.view.dock).toEqual([]);
    expect(h.engine.callsOf('stopByFile')).toEqual([
      [RAIN, 300],
      [WIND, 300],
    ]);
    expect(h.plugin.savedDocks.at(-1)).toEqual([]);
  });
});
describe('a file renamed in the vault', () => {
  it('moves a stopped row and leaves a playing or paused row on its old path', () => {
    const h = makeHarness([RAIN, WIND, LAKE]);
    h.view.dock = [row(RAIN, 'playing'), row(WIND, 'stopped'), row(LAKE, 'paused')];
    h.view.renameDockPath(RAIN, 'Sounds/storm.mp3', false);
    h.view.renameDockPath(WIND, 'Sounds/breeze.mp3', false);
    h.view.renameDockPath(LAKE, 'Sounds/pond.mp3', false);
    expect(h.view.dock.map((entry) => entry.path)).toEqual([RAIN, 'Sounds/breeze.mp3', LAKE]);
  });

  it('saves nothing when no row changes', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'stopped')];
    h.view.renameDockPath('Sounds/other.mp3', 'Sounds/else.mp3', false);
    expect(h.plugin.savedDocks).toEqual([]);
  });
});

describe('the saved dock', () => {
  it('comes back as stopped rows, once, and keeps nothing it cannot find', () => {
    const h = makeHarness([RAIN], false);
    h.plugin.collections.dockPaths = [RAIN, 'Offline/gone.mp3'];
    h.view.restoreDock();
    expect(h.view.dock).toEqual([row(RAIN, 'stopped')]);
    expect(h.view.dockRestored).toBe(true);
    h.view.restoreDock();
    expect(h.view.dock).toHaveLength(1);
  });

  it('waits for the library before it restores', () => {
    const h = makeHarness([], false);
    h.plugin.collections.dockPaths = [RAIN];
    h.view.restoreDock();
    expect(h.view.dockRestored).toBe(false);
    expect(h.view.dock).toEqual([]);
  });
});

describe('a sound started from outside the list', () => {
  it('is left to the caller when the view does not know it', async () => {
    const h = makeHarness([RAIN]);
    expect(await h.view.playPath('Sounds/none.mp3')).toBe(false);
  });

  it('starts the sound and gives it a row', async () => {
    const h = makeHarness([RAIN]);
    expect(await h.view.playPath(RAIN)).toBe(true);
    expect(h.engine.callsOf('play')).toHaveLength(1);
    expect(h.view.dock).toHaveLength(1);
  });
});

describe('a sound that is already in the dock, started from outside', () => {
  it('points to the row and plays nothing', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.categories.set(RAIN, 'music');
    await h.view.pickPath(RAIN);
    expect(await h.view.playPath(RAIN)).toBe(true);
    expect(Notice.messages).toEqual([
      'Better Soundboard: rain is already in the dock, use its row.',
    ]);
    expect(h.engine.callsOf('play')).toHaveLength(1);
  });
});

describe('the dice', () => {
  it('never plays the same sound twice before the others played', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.view.playRandom('all', [RAIN, WIND]);
    await h.flush();
    h.view.playRandom('all', [RAIN, WIND]);
    await h.flush();
    const played = h.engine.callsOf('play').map((call) => call[0]);
    expect(played).toHaveLength(2);
    expect(new Set(played)).toEqual(new Set([RAIN, WIND]));
  });

  it('says so when there is nothing to play', () => {
    const h = makeHarness([RAIN]);
    h.view.playRandom('none', []);
    expect(Notice.messages).toEqual(['Better Soundboard: no sound to play here.']);
  });

  it('says so when everything is already in the dock', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.categories.set(RAIN, 'music');
    await h.view.pickPath(RAIN);
    h.view.playRandom('all', [RAIN]);
    expect(Notice.messages).toEqual(['Better Soundboard: everything here is already in the dock.']);
  });

  it('forgets a sound that did not start', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.prepareResult = false;
    h.view.playRandom('all', [RAIN]);
    await h.flush();
    expect(h.view.randomMemory.get('all')).toEqual([]);
  });
});
describe('a scene', () => {
  const scene = { id: 's1', name: 'Storm', paths: [RAIN, WIND] };

  it('starts the sounds that exist', async () => {
    const h = makeHarness([RAIN]);
    await h.view.launchScene(scene);
    expect(h.engine.callsOf('play').map((call) => call[0])).toEqual([RAIN]);
    expect(h.plugin.prepared).toEqual([[RAIN, false, true]]);
  });

  it('cuts nothing while the lock is on', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.plugin.settings.exclusivePlayback = true;
    h.plugin.locked = true;
    await h.view.launchScene(scene);
    expect(h.engine.callsOf('stopAll')).toEqual([]);
    expect(h.engine.callsOf('play')).toHaveLength(2);
  });

  it('waits for the library', async () => {
    const h = makeHarness([]);
    await h.view.launchScene(scene);
    expect(Notice.messages).toEqual([
      'Better Soundboard: the library is still loading, try again in a moment.',
    ]);
  });

  it('says so when none of its sounds is in the library', async () => {
    const h = makeHarness([LAKE]);
    await h.view.launchScene(scene);
    expect(Notice.messages).toEqual(['Scene Storm: none of its sounds is in the library.']);
    expect(h.engine.callsOf('play')).toEqual([]);
  });

  it('says so and cuts nothing when it has no sound yet', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.settings.exclusivePlayback = true;
    await h.view.launchScene({ id: 's2', name: 'Later', paths: [] });
    expect(Notice.messages).toEqual(['Scene Later: it has no sound.']);
    expect(h.engine.callsOf('stopAll')).toEqual([]);
    expect(h.engine.callsOf('play')).toEqual([]);
  });

  it('counts the sounds it did not find', async () => {
    const h = makeHarness([RAIN]);
    await h.view.launchScene(scene);
    expect(Notice.messages).toEqual(['Scene Storm: 1 sound(s) not found, skipped.']);
  });

  it('cuts every other sound once with exclusive playback', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.plugin.settings.exclusivePlayback = true;
    await h.view.launchScene(scene);
    expect(h.engine.callsOf('stopAll')).toEqual([[300]]);
    expect(h.engine.callsOf('play')).toHaveLength(2);
  });

  it('makes the ambiences that are not in the scene leave when it brings an ambience', async () => {
    const h = makeHarness([RAIN, WIND, LAKE]);
    h.plugin.categories.set(LAKE, 'ambience');
    h.plugin.categories.set(WIND, 'ambience');
    h.view.dock = [row(LAKE, 'playing')];
    await h.view.launchScene(scene);
    expect(h.engine.callsOf('stopByFile')).toEqual([[LAKE, 300]]);
  });

  it('leaves the running ambiences alone when it has none', async () => {
    const h = makeHarness([RAIN, WIND, LAKE]);
    h.plugin.categories.set(LAKE, 'ambience');
    h.view.dock = [row(LAKE, 'playing')];
    await h.view.launchScene(scene);
    expect(h.engine.callsOf('stopByFile')).toEqual([]);
  });

  it('keeps a paused sound as it is and tells the user', async () => {
    const h = makeHarness([RAIN, WIND]);
    h.view.dock = [row(RAIN, 'paused')];
    await h.view.launchScene(scene);
    expect(Notice.messages).toEqual([
      'Scene Storm: 1 sound(s) stay paused, resume them with Pause.',
    ]);
    expect(h.engine.callsOf('play').map((call) => call[0])).toEqual([WIND]);
  });
});
describe('a view that opens while sounds play', () => {
  it('gives a row to each playing sound the library knows, with its playbacks', () => {
    const h = makeHarness([RAIN, WIND]);
    h.engine.playingPaths = [RAIN, 'Offline/gone.mp3'];
    h.engine.instances.set(RAIN, 2);
    h.engine.states.set(RAIN, 'playing');
    h.view.adoptRunning();
    expect(h.view.dock).toEqual([row(RAIN, 'playing', { instances: 2 })]);
  });

  it('does not add a row twice', () => {
    const h = makeHarness([RAIN]);
    h.engine.playingPaths = [RAIN];
    h.engine.instances.set(RAIN, 1);
    h.view.dock = [row(RAIN, 'stopped')];
    h.view.adoptRunning();
    expect(h.view.dock).toHaveLength(1);
  });
});

describe('the events of the engine', () => {
  it('ignores a sound that has no row', () => {
    const h = makeHarness([RAIN]);
    h.view.handleEvent({ type: 'start', filePath: RAIN, id: 'a' });
    expect(h.view.dock).toEqual([]);
    expect(h.redraws.count).toBe(0);
  });

  it('follows a start and draws the dock again', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'stopped')];
    h.engine.instances.set(RAIN, 1);
    h.view.handleEvent({ type: 'start', filePath: RAIN, id: 'a' });
    expect(h.view.dock[0]).toMatchObject({ state: 'playing', instances: 1 });
    expect(h.redraws.count).toBe(1);
  });

  it('keeps a row playing while another playback of the sound is left', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'playing', { instances: 2 })];
    h.engine.instances.set(RAIN, 1);
    h.engine.states.set(RAIN, 'playing');
    h.view.handleEvent({ type: 'stop', filePath: RAIN, id: 'a', reason: 'ended' });
    expect(h.view.dock[0]).toMatchObject({ state: 'playing', instances: 1 });
  });

  it('shows the row paused when the playbacks that are left are paused', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'playing', { instances: 2 })];
    h.engine.instances.set(RAIN, 1);
    h.engine.states.set(RAIN, 'paused');
    h.view.handleEvent({ type: 'stop', filePath: RAIN, id: 'a', reason: 'stopped' });
    expect(h.view.dock[0]).toMatchObject({ state: 'paused', instances: 1 });
  });

  it('ends the row when no playback is left', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'playing')];
    h.view.handleEvent({ type: 'stop', filePath: RAIN, id: 'a', reason: 'ended' });
    expect(h.view.dock[0]).toMatchObject({ state: 'ended', instances: 0 });
  });
});

describe('the settings of a start', () => {
  it('gives the engine the volume of the mix and keeps the saved volume on the row', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.volumes.set(RAIN, 0.5);
    h.plugin.effectiveVolumes.set(RAIN, 0.25);
    await h.view.pickPath(RAIN);
    expect(h.engine.callsOf('play')[0]?.[1]).toMatchObject({ volume: 0.25 });
    expect(h.view.dock[0]?.volume).toBe(0.5);
  });

  it('starts a row with the loop of the row, not the one of the sound', async () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'stopped', { loop: true })];
    await h.view.toggle(RAIN);
    expect(h.engine.callsOf('play')[0]?.[1]).toMatchObject({ loop: true });
    expect(h.engine.callsOf('setLoopByFile')).toEqual([[RAIN, true]]);
  });

  it('follows a slider and lists the rows for a scene', () => {
    const h = makeHarness([RAIN, WIND]);
    h.view.dock = [row(RAIN, 'playing'), row(WIND, 'stopped')];
    h.view.setVolume(WIND, 0.3);
    expect(h.view.dock.map((entry) => entry.volume)).toEqual([1, 0.3]);
    expect(h.view.paths()).toEqual([RAIN, WIND]);
  });

  it('is no longer loading once it failed', async () => {
    const h = makeHarness([RAIN]);
    h.plugin.categories.set(RAIN, 'music');
    h.engine.failPlay = true;
    await h.view.pickPath(RAIN);
    expect(h.view.starting.size).toBe(0);
    expect(errors).toHaveBeenCalledWith(
      'Better Soundboard: could not play',
      RAIN,
      expect.any(Error),
    );
  });
});

describe('the rows that do not exist', () => {
  it('leaves the dock alone for a toggle or a loop of an unknown row', async () => {
    const h = makeHarness([RAIN]);
    await h.view.toggle(RAIN);
    h.view.toggleLoop(RAIN);
    expect(h.engine.calls).toEqual([]);
    expect(h.redraws.count).toBe(0);
  });

  it('still removes a row whose sound the library lost', async () => {
    const h = makeHarness([]);
    h.view.dock = [row(RAIN, 'stopped')];
    await h.view.close(RAIN);
    expect(h.view.dock).toEqual([]);
    expect(h.engine.callsOf('stopByFile')).toEqual([]);
  });

  it('follows a folder that moved, for the rows that do not play', () => {
    const h = makeHarness([RAIN]);
    h.view.dock = [row(RAIN, 'stopped')];
    h.view.renameDockPath('Sounds', 'Music', true);
    expect(h.view.dock[0]?.path).toBe('Music/rain.mp3');
    expect(h.plugin.savedDocks.at(-1)).toEqual(['Music/rain.mp3']);
  });
});
