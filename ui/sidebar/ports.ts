import type {
  GlobalPlaybackState,
  PathPlaybackState,
  PlaybackEvent,
  PlayOptions,
} from '../../audio/AudioEngine';
import type { SoundboardSettings } from '../../settings';
import type { Collections } from '../../util/collections';
import type { LibraryFile } from '../../util/externalFiles';
import type { TagType } from '../../util/soundTags';

/**
 * The part of the audio engine that the playback controller uses.
 * The real engine satisfies it as it is; a test uses a fake.
 */
export interface EnginePort {
  on(cb: (e: PlaybackEvent) => void): () => unknown;
  play(file: LibraryFile, opts?: PlayOptions): Promise<unknown>;
  stopAll(fadeOutMs?: number): Promise<unknown>;
  stopByFile(file: LibraryFile, fadeOutMs?: number): Promise<unknown>;
  pauseByFile(file: LibraryFile, fadeOutMs?: number): Promise<unknown>;
  resumeByFile(file: LibraryFile, fadeInMs?: number): Promise<unknown>;
  setLoopByFile(file: LibraryFile, loop: boolean): void;
  getPlayingFilePaths(): string[];
  getPathInstanceCount(path: string): number;
  getPathPlaybackState(path: string): PathPlaybackState;
  getPathProgress(path: string): { elapsedSeconds: number; durationSeconds: number } | null;
  getGlobalPlaybackState(): GlobalPlaybackState;
}

/**
 * The part of the plugin that the playback controller uses: sound rules,
 * start preparation, the recents and the saved dock.
 */
export interface PluginPort {
  readonly engine: EnginePort;
  readonly settings: Pick<
    SoundboardSettings,
    'exclusivePlayback' | 'replaceAmbience' | 'defaultFadeOutMs'
  >;
  getCategoryForPath(path: string): TagType;
  getEffectiveLoopForPath(path: string): boolean;
  getEffectiveVolumeForPath(path: string, rawVolume?: number): number;
  getFadeInMsForPath(path: string): number;
  getSoundPref(path: string): { volume?: number };
  isLocked(): boolean;
  prepareBeforeStartingSingle(
    file: LibraryFile,
    forceExclusive?: boolean,
    skipExclusive?: boolean,
  ): Promise<boolean>;
  replaceOtherAmbiences(startedPath: string): void;
  recordRecent(path: string, refresh?: boolean): void;
  getCollections(): Readonly<Pick<Collections, 'dockPaths'>>;
  setDockPaths(paths: readonly string[]): void;
}
