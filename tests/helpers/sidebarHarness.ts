import { Notice, TFile } from '../stubs/obsidian';
import type { PlaybackEvent } from '../../audio/AudioEngine';
import { DockController, type DockHost } from '../../ui/sidebar/DockController';
import type { EnginePort, PluginPort } from '../../ui/sidebar/ports';
import type { LibraryFile } from '../../util/externalFiles';
import type { DockEntry } from '../../util/dockState';
import type { Scene } from '../../util/collections';

export type Category = 'ambience' | 'music' | 'effect';

export interface PlayOptions {
  volume: number;
  loop: boolean;
  fadeInMs: number;
}

/** Records every call the view makes to the audio engine and answers with what a real one would. */
export class FakeEngine implements EnginePort {
  readonly calls: Array<[string, ...unknown[]]> = [];
  readonly states = new Map<string, 'playing' | 'paused'>();
  readonly instances = new Map<string, number>();
  failPlay = false;
  /** Stop all pressed while the sound loads: play returns without a playback. */
  dropOnPlay = false;
  playingPaths: string[] = [];

  callsOf(name: string): unknown[][] {
    return this.calls.filter((call) => call[0] === name).map((call) => call.slice(1));
  }

  play(file: TFile, options: PlayOptions): Promise<void> {
    this.calls.push(['play', file.path, options]);
    if (this.failPlay) return Promise.reject(new Error('engine failure'));
    if (!this.dropOnPlay) {
      this.states.set(file.path, 'playing');
      this.instances.set(file.path, (this.instances.get(file.path) ?? 0) + 1);
    }
    return Promise.resolve();
  }
  stopByFile(file: TFile, fadeOutMs: number): Promise<void> {
    this.calls.push(['stopByFile', file.path, fadeOutMs]);
    return Promise.resolve();
  }
  stopAll(fadeOutMs: number): Promise<void> {
    this.calls.push(['stopAll', fadeOutMs]);
    return Promise.resolve();
  }
  pauseByFile(file: TFile, fadeOutMs: number): Promise<void> {
    this.calls.push(['pauseByFile', file.path, fadeOutMs]);
    return Promise.resolve();
  }
  resumeByFile(file: TFile, fadeInMs: number): Promise<void> {
    this.calls.push(['resumeByFile', file.path, fadeInMs]);
    return Promise.resolve();
  }
  setLoopByFile(file: TFile, loop: boolean): void {
    this.calls.push(['setLoopByFile', file.path, loop]);
  }
  getPlayingFilePaths(): string[] {
    return this.playingPaths;
  }
  getPathInstanceCount(path: string): number {
    return this.instances.get(path) ?? 0;
  }
  getPathPlaybackState(path: string): 'playing' | 'paused' | 'none' {
    return this.states.get(path) ?? 'none';
  }
  getPathProgress(): null {
    return null;
  }
  getGlobalPlaybackState(): 'none' {
    return 'none';
  }
  on(): () => void {
    return () => undefined;
  }
}

/** The parts of the plugin the sidebar reads, with simple and visible answers. */
export class FakePlugin implements PluginPort {
  readonly engine = new FakeEngine();
  readonly settings = {
    exclusivePlayback: false,
    replaceAmbience: true,
    defaultFadeOutMs: 300,
  };
  readonly categories = new Map<string, Category>();
  readonly volumes = new Map<string, number>();
  /** The volume the engine receives, which the tags and the mix can change: the row keeps the saved one. */
  readonly effectiveVolumes = new Map<string, number>();
  readonly loops = new Map<string, boolean>();
  readonly collections = {
    favorites: [] as string[],
    recents: [] as string[],
    scenes: [] as Scene[],
    dockPaths: [] as string[],
  };
  readonly recorded: Array<[string, boolean]> = [];
  readonly replaced: string[] = [];
  readonly prepared: Array<[string, boolean, boolean]> = [];
  readonly savedDocks: string[][] = [];
  /** What the host was asked to do, in order: "redraw" and "save". */
  readonly events: string[] = [];
  locked = false;
  prepareResult = true;

  getCategoryForPath(path: string): Category {
    return this.categories.get(path) ?? 'effect';
  }
  getEffectiveVolumeForPath(path: string): number {
    return this.effectiveVolumes.get(path) ?? this.volumes.get(path) ?? 1;
  }
  getEffectiveLoopForPath(path: string): boolean {
    return this.loops.get(path) ?? false;
  }
  getFadeInMsForPath(): number {
    return 1000;
  }
  getSoundPref(path: string): { volume?: number } {
    const volume = this.volumes.get(path);
    return volume === undefined ? {} : { volume };
  }
  getSoundTags(): readonly never[] {
    return [];
  }
  getTagIdsForPath(): readonly string[] {
    return [];
  }
  getCollections(): typeof this.collections {
    return this.collections;
  }
  isLocked(): boolean {
    return this.locked;
  }
  recordRecent(path: string, refresh = true): void {
    this.recorded.push([path, refresh]);
  }
  replaceOtherAmbiences(path: string): void {
    this.replaced.push(path);
  }
  setDockPaths(paths: readonly string[]): void {
    this.collections.dockPaths = [...paths];
    this.savedDocks.push([...paths]);
    this.events.push('save');
  }
  prepareBeforeStartingSingle(
    file: TFile,
    flag: boolean,
    skipExclusive: boolean,
  ): Promise<boolean> {
    this.prepared.push([file.path, flag, skipExclusive]);
    return Promise.resolve(this.prepareResult);
  }
}

/** What the characterization drives: the working parts of one dock, by the names they had in 3.1.x. */
interface DockInternals {
  dock: DockEntry[];
  readonly dockRestored: boolean;
  readonly starting: Set<string>;
  readonly randomMemory: Map<string, string[]>;
  pickPath(path: string, fromShortcuts?: boolean): Promise<boolean>;
  toggle(path: string): Promise<void>;
  toggleLoop(path: string): void;
  close(path: string): Promise<void>;
  clearDock(): Promise<void>;
  restoreDock(): void;
  playRandom(scope: string, paths: readonly string[]): void;
  playPath(path: string): Promise<boolean>;
  renameDockPath(oldPath: string, newPath: string, isFolder: boolean): void;
  launchScene(scene: Scene): Promise<void>;
  adoptRunning(): void;
  handleEvent(event: PlaybackEvent): void;
  setVolume(path: string, volume: number): void;
  paths(): string[];
  isGreyedOut(path: string): boolean;
  subscribe(listener: () => void): () => void;
}

export interface Harness {
  plugin: FakePlugin;
  engine: FakeEngine;
  view: DockInternals;
  /** How many times the controller asked its view to draw the dock again. */
  readonly redraws: { count: number };
  /** Waits for the promises the controller started and did not return. */
  flush(): Promise<void>;
}

/** One open view of the soundboard: it hears about the dock and draws it again. */
export interface OpenView {
  dock: DockInternals;
  readonly redraws: { count: number };
  /** The rows this view drew the last time the controller told it the dock changed. */
  readonly seen: { rows: readonly DockEntry[] };
  /** The view closes: it stops hearing about the dock. */
  close(): void;
}

interface ControllerInternals {
  dock: DockEntry[];
  restored: boolean;
  starting: Set<string>;
  randomMemory: Map<string, string[]>;
}

const run = (promise: Promise<unknown>): void => {
  promise.catch((err: unknown) => {
    console.error('Better Soundboard: sidebar action failed:', err);
  });
};

function internalsOf(controller: DockController, restored: boolean): DockInternals {
  const inner = controller as unknown as ControllerInternals;
  // A renamed private field must break the harness, not silently pass the tests.
  if (!('restored' in inner) || !('starting' in inner) || !('randomMemory' in inner)) {
    throw new Error('DockController no longer has the fields the harness drives');
  }
  inner.restored = restored;
  return {
    get dock() {
      return inner.dock;
    },
    set dock(rows: DockEntry[]) {
      inner.dock = rows;
    },
    get dockRestored() {
      return inner.restored;
    },
    starting: inner.starting,
    randomMemory: inner.randomMemory,
    pickPath: (path, fromShortcuts) => controller.pickPath(path, fromShortcuts),
    toggle: (path) => controller.toggle(path),
    toggleLoop: (path) => controller.toggleLoop(path),
    close: (path) => controller.close(path),
    clearDock: () => controller.clear(),
    restoreDock: () => controller.restore(),
    playRandom: (scope, paths) => controller.playRandom(scope, paths, run),
    playPath: (path) => controller.playPath(path),
    renameDockPath: (oldPath, newPath, isFolder) =>
      controller.renameDockPath(oldPath, newPath, isFolder),
    launchScene: (scene) => controller.launchScene(scene, run),
    adoptRunning: () => controller.adoptRunning(),
    handleEvent: (event) => controller.handleEvent(event),
    setVolume: (path, volume) => controller.setVolume(path, volume),
    paths: () => controller.paths(),
    isGreyedOut: (path) => controller.isGreyedOut(path),
    subscribe: (listener) => controller.subscribe(listener),
  };
}

/** Several views of the soundboard on one plugin: they share the one dock the plugin owns. */
export function makeViews(
  files: readonly string[],
  count: number,
  restored = true,
): { plugin: FakePlugin; views: OpenView[] } {
  Notice.messages.length = 0;
  const plugin = new FakePlugin();
  const library = new Map(files.map((path) => [path, new TFile(path)]));
  const host: DockHost = {
    plugin,
    file: (path) => library.get(path) as unknown as LibraryFile | undefined,
    hasLibrary: () => library.size > 0,
    notify: (message) => {
      new Notice(message);
    },
  };
  const controller = new DockController(host);
  const dock = internalsOf(controller, restored);
  const views = Array.from({ length: count }, (): OpenView => {
    const redraws = { count: 0 };
    const seen = { rows: [] as readonly DockEntry[] };
    const close = controller.subscribe(() => {
      redraws.count++;
      seen.rows = [...controller.entries];
      plugin.events.push('redraw');
    });
    return { dock, redraws, seen, close };
  });
  return { plugin, views };
}

export function makeHarness(files: readonly string[] = [], restored = true): Harness {
  const { plugin, views } = makeViews(files, 1, restored);
  const only = views[0];
  return {
    plugin,
    engine: plugin.engine,
    view: only.dock,
    redraws: only.redraws,
    flush: async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    },
  };
}
export function row(
  path: string,
  state: DockEntry['state'],
  extra: Partial<DockEntry> = {},
): DockEntry {
  const name =
    path
      .split('/')
      .pop()
      ?.replace(/\.[^.]+$/, '') ?? path;
  return {
    path,
    name,
    state,
    loop: false,
    volume: 1,
    instances: state === 'stopped' ? 0 : 1,
    ...extra,
  };
}
