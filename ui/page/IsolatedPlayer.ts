import { Component } from 'obsidian';
import type BetterSoundboardPlugin from '../../main';
import { getLibraryFileResourcePath } from '../../util/externalFiles';
import {
  IDLE,
  isActive,
  playbackReducer,
  type PlaybackEvent,
  type PlaybackState,
} from '../../util/isolatedPlayback';
import { tr } from '../../i18n';

/** Listening volume at the start of a session; it is never saved. */
export const DEFAULT_LISTEN_VOLUME = 0.5;

/**
 * Listens to one sound for the page. It is a plain audio element, apart from
 * the audio engine and the dock: no fade, no volume of band, and the Stop all
 * button of the sidebar does not reach it.
 */
export default class IsolatedPlayer extends Component {
  private state: PlaybackState = IDLE;
  private audio: HTMLAudioElement | undefined;
  private volume = DEFAULT_LISTEN_VOLUME;
  private readonly listeners = new Set<(state: PlaybackState) => void>();

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super();
  }

  onunload(): void {
    this.dispatch({ type: 'close' });
    this.release();
    this.listeners.clear();
  }

  getState(): PlaybackState {
    return this.state;
  }

  getVolume(): number {
    return this.volume;
  }

  /** Calls back on every change of state; returns the way to stop. */
  onChange(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.audio) this.audio.volume = this.volume;
  }

  start(path: string): void {
    const file = this.plugin.findLibraryFileByPath(path);
    this.release();
    this.dispatch({ type: 'start', path });
    if (!file) {
      this.dispatch({ type: 'error', path, message: tr('player.error') });
      return;
    }
    try {
      this.play(path, getLibraryFileResourcePath(this.plugin.app, file));
    } catch (error) {
      // Nothing can play: the page must not stay on "loading".
      this.fail(path, error);
    }
  }

  private play(path: string, src: string): void {
    // Under the panel: a document takes no second child, createEl on it throws.
    const audio = this.host.createEl('audio');
    audio.volume = this.volume;
    // An element that was replaced can still fire late: only the current one counts.
    const current = (): boolean => this.audio === audio;
    audio.addEventListener('playing', () => {
      if (current()) this.dispatch({ type: 'playing', path });
    });
    audio.addEventListener('ended', () => {
      if (current()) this.dispatch({ type: 'ended', path });
    });
    audio.addEventListener('error', () => {
      if (current()) this.fail(path, audio.error);
    });
    this.audio = audio;
    audio.src = src;
    audio.play().catch((error: unknown) => {
      // A pause() of our own rejects a pending play() with an AbortError.
      if (!current() || (error as Error | undefined)?.name === 'AbortError') {
        return;
      }
      this.fail(path, error);
    });
  }

  private fail(path: string, error: unknown): void {
    console.error('Better Soundboard: listening failed', path, error);
    this.dispatch({ type: 'error', path, message: tr('player.error') });
  }

  stop(): void {
    this.dispatch({ type: 'stop' });
  }

  /** The user left the Library tab. */
  leave(): void {
    this.dispatch({ type: 'leave' });
  }

  private dispatch(event: PlaybackEvent): void {
    const next = playbackReducer(this.state, event);
    if (next === this.state) return;
    this.state = next;
    if (!isActive(next)) this.release();
    for (const listener of this.listeners) listener(next);
  }

  private release(): void {
    const audio = this.audio;
    this.audio = undefined;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    audio.remove();
  }
}
