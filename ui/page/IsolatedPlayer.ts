import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { getLibraryFileResourcePath } from "../../util/externalFiles";
import {
  IDLE,
  isActive,
  playbackReducer,
  type PlaybackEvent,
  type PlaybackState,
} from "../../util/isolatedPlayback";

export const PLAY_ERROR_MESSAGE =
  "This sound could not be played: the file is missing or its format is not supported. Check that it is still in the library.";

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
    this.dispatch({ type: "close" });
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
    this.dispatch({ type: "start", path });
    if (!file) {
      this.dispatch({ type: "error", path, message: PLAY_ERROR_MESSAGE });
      return;
    }
    const audio = this.host.doc.createEl("audio");
    audio.volume = this.volume;
    // An element that was replaced can still fire late: only the current one counts.
    const current = (): boolean => this.audio === audio;
    audio.addEventListener("playing", () => {
      if (current()) this.dispatch({ type: "playing", path });
    });
    audio.addEventListener("ended", () => {
      if (current()) this.dispatch({ type: "ended", path });
    });
    audio.addEventListener("error", () => {
      if (current()) {
        this.dispatch({ type: "error", path, message: PLAY_ERROR_MESSAGE });
      }
    });
    this.audio = audio;
    audio.src = getLibraryFileResourcePath(this.plugin.app, file);
    audio.play().catch((error: unknown) => {
      // A pause() of our own rejects a pending play() with an AbortError.
      if (!current() || (error as Error | undefined)?.name === "AbortError") {
        return;
      }
      this.dispatch({ type: "error", path, message: PLAY_ERROR_MESSAGE });
    });
  }
  stop(): void {
    this.dispatch({ type: "stop" });
  }

  /** The sound shown in the detail changed: another one, or none. */
  select(path: string | undefined): void {
    this.dispatch({ type: "select", path });
  }

  /** The user left the Library tab. */
  leave(): void {
    this.dispatch({ type: "leave" });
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
    audio.removeAttribute("src");
    audio.load();
  }
}
