/**
 * State of the isolated listening of the page. The player lives outside the
 * audio engine and the dock: this module only says what the page shows.
 */
export type PlaybackState =
  | { status: "idle" }
  | { status: "loading"; path: string }
  | { status: "playing"; path: string }
  | { status: "error"; path: string; message: string };

export type PlaybackEvent =
  | { type: "start"; path: string }
  | { type: "playing"; path: string }
  | { type: "ended"; path: string }
  | { type: "error"; path: string; message: string }
  | { type: "stop" }
  | { type: "leave" }
  | { type: "close" };

export const IDLE: PlaybackState = { status: "idle" };

/** True while a sound loads or plays, that is while the audio element runs. */
export function isActive(
  state: PlaybackState,
): state is Extract<PlaybackState, { status: "loading" | "playing" }> {
  return state.status === "loading" || state.status === "playing";
}

/** True while this very sound loads or plays. */
export function isListening(state: PlaybackState, path: string): boolean {
  return isActive(state) && state.path === path;
}

/**
 * One sound at a time. Every way out (stop, another sound, another tab,
 * closing the page) ends the listening; an error keeps its path and message
 * until the user does something else. Choosing another sound in the list does
 * not end it. Events of a sound that was replaced are ignored.
 */
export function playbackReducer(
  state: PlaybackState,
  event: PlaybackEvent,
): PlaybackState {
  switch (event.type) {
    case "start":
      return { status: "loading", path: event.path };
    case "playing":
      return state.status === "loading" && state.path === event.path
        ? { status: "playing", path: event.path }
        : state;
    case "ended":
      return isActive(state) && state.path === event.path ? IDLE : state;
    case "error":
      return isActive(state) && state.path === event.path
        ? { status: "error", path: event.path, message: event.message }
        : state;
    case "stop":
    case "leave":
    case "close":
      return IDLE;
  }
}
