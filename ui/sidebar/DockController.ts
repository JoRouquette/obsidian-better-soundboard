import {
  addEntry,
  applyEvent,
  applyEventWithInstances,
  clearEntries,
  closeEntry,
  hasEntry,
  renameEntries,
  setLoop,
  setVolume,
  toggleAction,
  type DockEntry,
} from '../../util/dockState';
import {
  dockPathsOf,
  mergeDockPaths,
  restoreDockEntries,
  type Scene,
} from '../../util/collections';
import type { PlaybackEvent } from '../../audio/AudioEngine';
import type { LibraryFile } from '../../util/externalFiles';
import { singleFadeOutMs } from '../../util/fades';
import { nextRandom } from '../../util/randomPick';
import { ambiencesToLeave } from '../../util/soundTags';
import type { PluginPort } from './ports';
import { tr } from '../../i18n';

/** What the plugin gives the controller: the library it knows and the way to tell the user. */
export interface DockHost {
  readonly plugin: PluginPort;
  /** The sound of the library at this path, if the view knows it. */
  file(path: string): LibraryFile | undefined;
  /** False until the library was read: nothing can be restored or launched before. */
  hasLibrary(): boolean;
  notify(message: string): void;
}

/** Runs a promise that nobody awaits, so that an engine error never goes unhandled. */
export type Run = (promise: Promise<unknown>) => void;

/**
 * The state of the dock and the rules that start, stop and restore its sounds. The plugin owns
 * the one controller; every open view subscribes to it and draws the same rows.
 */
export class DockController {
  private dock: DockEntry[] = [];
  /** Set once the saved dock was read; before that, the dock is never written back. */
  private restored = false;
  private readonly starting = new Set<string>();
  /** What the dice already played, per folder or tag. Kept while the plugin runs. */
  private readonly randomMemory = new Map<string, string[]>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: DockHost) {}

  /** A view asks to hear about every change of the dock; the result stops it. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    // A view that fails to draw must not keep the other views, or the sound, waiting.
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch (err) {
        console.error('Better Soundboard: a view could not draw the dock:', err);
      }
    }
  }

  get entries(): readonly DockEntry[] {
    return this.dock;
  }

  /** A music or an ambience already in the dock cannot start twice; an effect always can. */
  isGreyedOut(path: string): boolean {
    return hasEntry(this.dock, path) && this.host.plugin.getCategoryForPath(path) !== 'effect';
  }

  // ===== Engine and library =====

  /** Sounds already playing when the view opens (the view was closed and reopened). */
  adoptRunning(): void {
    const engine = this.host.plugin.engine;
    let adopted = false;
    for (const path of engine.getPlayingFilePaths()) {
      const file = this.host.file(path);
      if (!file || hasEntry(this.dock, path)) continue;
      adopted = true;
      this.dock = addEntry(this.dock, this.rowOf(file));
      this.dock = applyEventWithInstances(
        this.dock,
        { type: 'start', filePath: path },
        engine.getPathInstanceCount(path),
        engine.getPathPlaybackState(path) === 'paused',
      );
    }
    // The other open views draw the adopted rows too.
    if (adopted) this.changed();
  }

  /** An engine event: the row of the sound follows the playbacks that are left. */
  handleEvent(event: PlaybackEvent): void {
    if (!hasEntry(this.dock, event.filePath)) return;
    const engine = this.host.plugin.engine;
    this.dock = applyEventWithInstances(
      this.dock,
      event,
      engine.getPathInstanceCount(event.filePath),
      engine.getPathPlaybackState(event.filePath) === 'paused',
    );
    this.changed();
  }

  /**
   * The saved rows come back as stopped rows once the library is known;
   * nothing starts by itself. A saved sound the library does not hold is kept.
   */
  restore(): void {
    if (this.restored || !this.host.hasLibrary()) return;
    this.restored = true;
    const plugin = this.host.plugin;
    const rows = restoreDockEntries(plugin.getCollections().dockPaths, (path) => {
      const file = this.host.file(path);
      if (!file) return undefined;
      return {
        name: file.basename,
        loop: plugin.getEffectiveLoopForPath(path),
        volume: plugin.getSoundPref(path).volume ?? 1,
      };
    });
    let added = false;
    for (const row of rows) {
      if (hasEntry(this.dock, row.path)) continue;
      this.dock = [...this.dock, row];
      added = true;
    }
    // Every open view draws the restored rows, without waiting for the next library refresh.
    if (added) this.changed();
  }

  /** A sound of the dock was renamed or moved in the vault: its row follows the file. */
  renameDockPath(oldPath: string, newPath: string, isFolder: boolean): void {
    // A row that plays keeps its path: the engine knows the sound under the old one.
    const next = this.dock.flatMap((entry) =>
      entry.state === 'playing' || entry.state === 'paused'
        ? [entry]
        : renameEntries([entry], oldPath, newPath, isFolder),
    );
    if (JSON.stringify(next) === JSON.stringify(this.dock)) return;
    this.dock = next;
    this.changed();
    this.save();
  }

  /** The volume of a row follows a slider. */
  setVolume(path: string, volume: number): void {
    this.dock = setVolume(this.dock, path, volume);
  }

  /** The paths of the rows, for a scene made from the dock. */
  paths(): string[] {
    return dockPathsOf(this.dock);
  }

  // ===== Starting =====

  /** A click on a sound of the list, of the favourites or of the recents. */
  async pickPath(path: string, fromShortcuts = false): Promise<boolean> {
    const file = this.host.file(path);
    if (!file) return false;
    if (this.isGreyedOut(file.path)) return false;
    this.dock = addEntry(this.dock, this.rowOf(file));
    this.changed();
    this.save();
    const started = await this.startFile(file);
    if (!started) {
      this.markNotStarted(file.path);
      return false;
    }
    // A click on the recents or favourites must not move the list under the cursor.
    this.host.plugin.recordRecent(file.path, !fromShortcuts);
    return true;
  }

  /** A sound started from outside the list (Quick play): same rules, and a row in the dock. */
  async playPath(path: string): Promise<boolean> {
    const file = this.host.file(path);
    // Unknown to this view (root file, JSON playlist track, library not loaded): the caller plays it.
    if (!file) return false;
    if (this.isGreyedOut(path)) {
      this.host.notify(tr('dock.alreadyThere', { name: file.basename }));
      return true;
    }
    await this.pickPath(path);
    return true;
  }

  /**
   * Plays one sound of the scope that did not play yet. A music or ambience that is
   * in the dock cannot start again: it is skipped, but it stays in the memory.
   */
  playRandom(scope: string, paths: readonly string[], run: Run): void {
    const inLibrary = paths.filter((path) => this.host.file(path) !== undefined);
    const memory = this.randomMemory.get(scope) ?? [];
    const pick = nextRandom(
      inLibrary,
      memory,
      Math.random,
      inLibrary.filter((path) => this.isGreyedOut(path)),
    );
    if (!pick) {
      this.host.notify(inLibrary.length > 0 ? tr('dock.allThere') : tr('dock.nothing'));
      return;
    }
    // Remembered at once, so two quick clicks do not draw the same sound;
    // forgotten again when the sound did not start.
    this.randomMemory.set(scope, pick.played);
    run(
      this.pickPath(pick.path).then((started) => {
        if (started) return;
        const current = this.randomMemory.get(scope) ?? [];
        this.randomMemory.set(
          scope,
          current.filter((path) => path !== pick.path),
        );
      }),
    );
  }

  /**
   * Starts every sound of a scene with its saved volume and main tag. The
   * ambiences that are not in the scene leave (when the setting is on); the
   * ambiences of the scene play together.
   */
  async launchScene(scene: Scene, run: Run): Promise<void> {
    const plugin = this.host.plugin;
    // Nothing to start: what is playing stays as it is.
    if (scene.paths.length === 0) {
      this.host.notify(tr('dock.sceneNoSound', { name: scene.name }));
      return;
    }
    if (!this.host.hasLibrary()) {
      this.host.notify(tr('dock.loading'));
      return;
    }
    const paths = scene.paths.filter((path) => this.host.file(path) !== undefined);
    if (paths.length === 0) {
      this.host.notify(tr('dock.sceneEmpty', { name: scene.name }));
      return;
    }
    const missing = scene.paths.length - paths.length;
    if (missing > 0)
      this.host.notify(tr('dock.sceneMissing', { name: scene.name, count: missing }));

    // With exclusive playback the scene cuts the other sounds once, then its own sounds start together.
    // The lock keeps every playing sound: nothing is cut implicitly.
    if (plugin.isLocked()) {
      // The scene only adds its sounds.
    } else if (plugin.settings.exclusivePlayback) {
      await plugin.engine.stopAll(plugin.settings.defaultFadeOutMs);
    } else if (plugin.settings.replaceAmbience) {
      // An ambience still loading is not in the engine yet: the dock rows count too.
      const running = [
        ...plugin.engine.getPlayingFilePaths().map((path) => ({ path, state: 'playing' })),
        ...this.dock,
      ];
      for (const path of ambiencesToLeave(running, paths, (p) => plugin.getCategoryForPath(p))) {
        const other = this.host.file(path);
        if (other) run(plugin.engine.stopByFile(other, this.fadeOutMs()));
      }
    }
    const paused = paths.filter((path) =>
      this.dock.some((e) => e.path === path && e.state === 'paused'),
    );
    if (paused.length > 0) {
      this.host.notify(tr('dock.scenePaused', { name: scene.name, count: paused.length }));
    }
    await Promise.allSettled(paths.map((path) => this.playForScene(path)));
  }

  // ===== Rows =====

  async toggle(path: string): Promise<void> {
    const file = this.host.file(path);
    const entry = this.dock.find((e) => e.path === path);
    if (!file || !entry) return;
    const plugin = this.host.plugin;
    const action = toggleAction(entry);
    if (action === 'pause') {
      await plugin.engine.pauseByFile(file, this.fadeOutMs());
    } else if (action === 'resume') {
      await plugin.engine.resumeByFile(file, plugin.getFadeInMsForPath(path));
    } else {
      const started = await this.startFile(file);
      if (!started && !this.starting.has(path)) this.markNotStarted(path);
    }
  }

  toggleLoop(path: string): void {
    const entry = this.dock.find((e) => e.path === path);
    if (!entry) return;
    const loop = !entry.loop;
    this.dock = setLoop(this.dock, path, loop);
    // The choice belongs to the dock row: the saved preference of the sound is left alone.
    const file = this.host.file(path);
    if (file) this.host.plugin.engine.setLoopByFile(file, loop);
    this.changed();
  }

  async close(path: string): Promise<void> {
    const file = this.host.file(path);
    this.dock = closeEntry(this.dock, path);
    this.changed();
    this.save();
    if (file) await this.host.plugin.engine.stopByFile(file, this.fadeOutMs());
  }

  /** Empties the dock and stops what it held. Stop all alone never empties it. */
  async clear(): Promise<void> {
    const paths = this.dock.map((entry) => entry.path);
    this.dock = clearEntries();
    this.changed();
    this.save();
    await Promise.allSettled(
      paths.map((path) => {
        const file = this.host.file(path);
        return file
          ? this.host.plugin.engine.stopByFile(file, this.fadeOutMs())
          : Promise.resolve();
      }),
    );
  }

  // ===== Inside =====

  private save(): void {
    if (!this.restored) return;
    const plugin = this.host.plugin;
    plugin.setDockPaths(
      mergeDockPaths(
        dockPathsOf(this.dock),
        plugin.getCollections().dockPaths,
        (path) => this.host.file(path) !== undefined,
      ),
    );
  }

  private rowOf(file: LibraryFile): Pick<DockEntry, 'path' | 'name' | 'loop' | 'volume'> {
    const plugin = this.host.plugin;
    return {
      path: file.path,
      name: file.basename,
      loop: plugin.getEffectiveLoopForPath(file.path),
      volume: plugin.getSoundPref(file.path).volume ?? 1,
    };
  }

  private fadeOutMs(): number {
    return singleFadeOutMs(this.host.plugin.settings);
  }

  /**
   * Marks an entry as stopped when its sound did not start. An effect that
   * still plays from an earlier click keeps its row.
   */
  private markNotStarted(path: string): void {
    if (this.host.plugin.engine.getPathInstanceCount(path) > 0) return;
    this.dock = applyEvent(this.dock, { type: 'stop', filePath: path, reason: 'stopped' });
    this.changed();
  }

  /** A sound that already plays or is paused stays as it is; any other row starts again. */
  private async playForScene(path: string): Promise<void> {
    const file = this.host.file(path);
    if (!file) return;
    const entry = this.dock.find((e) => e.path === path);
    if (entry && (entry.state === 'playing' || entry.state === 'paused')) return;
    this.dock = addEntry(this.dock, this.rowOf(file));
    this.changed();
    this.save();
    const started = await this.startFile(file, { replaceAmbiences: false, skipExclusive: true });
    if (!started) this.markNotStarted(path);
  }

  /**
   * Starts a sound with its saved settings. Returns false when nothing plays:
   * stop all pressed meanwhile, or the engine failed.
   */
  private async startFile(
    file: LibraryFile,
    options: { replaceAmbiences?: boolean; skipExclusive?: boolean } = {},
  ): Promise<boolean> {
    const { replaceAmbiences = true, skipExclusive = false } = options;
    const plugin = this.host.plugin;
    // An effect can start again while it plays: only the others wait for their loading.
    const guarded = plugin.getCategoryForPath(file.path) !== 'effect';
    if (guarded) {
      if (this.starting.has(file.path)) return false;
      this.starting.add(file.path);
    }
    try {
      if (!(await plugin.prepareBeforeStartingSingle(file, false, skipExclusive))) return false;
      await plugin.engine.play(file, {
        volume: plugin.getEffectiveVolumeForPath(file.path),
        loop:
          this.dock.find((e) => e.path === file.path)?.loop ??
          plugin.getEffectiveLoopForPath(file.path),
        fadeInMs: plugin.getFadeInMsForPath(file.path),
      });
      // Stop all pressed while the sound was loading: the engine drops it without an event.
      if (plugin.engine.getPathPlaybackState(file.path) === 'none') return false;
      // The other ambiences leave only once this one really plays.
      if (replaceAmbiences) plugin.replaceOtherAmbiences(file.path);
      // The loop button may have been pressed while the sound was still loading.
      const row = this.dock.find((e) => e.path === file.path);
      if (row) plugin.engine.setLoopByFile(file, row.loop);
      return true;
    } catch (err) {
      console.error('Better Soundboard: could not play', file.path, err);
      this.host.notify(tr('dock.playFailed', { name: file.basename }));
      return false;
    } finally {
      if (guarded) this.starting.delete(file.path);
    }
  }
}
