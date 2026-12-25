import { describe, expect, it } from "vitest";
import {
  IDLE,
  isActive,
  isListening,
  playbackReducer,
  type PlaybackState,
} from "../util/isolatedPlayback";

const loading = (path: string): PlaybackState => ({ status: "loading", path });
const playing = (path: string): PlaybackState => ({ status: "playing", path });
const failed = (path: string): PlaybackState => ({
  status: "error",
  path,
  message: "boom",
});

describe("playbackReducer, start", () => {
  it("loads the sound from idle", () => {
    expect(playbackReducer(IDLE, { type: "start", path: "a.mp3" })).toEqual(
      loading("a.mp3"),
    );
  });

  it("replaces a sound that is playing: one sound at a time", () => {
    expect(
      playbackReducer(playing("a.mp3"), { type: "start", path: "b.mp3" }),
    ).toEqual(loading("b.mp3"));
  });

  it("replaces a sound that is loading", () => {
    expect(
      playbackReducer(loading("a.mp3"), { type: "start", path: "b.mp3" }),
    ).toEqual(loading("b.mp3"));
  });

  it("starts again after an error and drops the message", () => {
    expect(
      playbackReducer(failed("a.mp3"), { type: "start", path: "a.mp3" }),
    ).toEqual(loading("a.mp3"));
  });
});

describe("playbackReducer, playing", () => {
  it("moves a loading sound to playing", () => {
    expect(
      playbackReducer(loading("a.mp3"), { type: "playing", path: "a.mp3" }),
    ).toEqual(playing("a.mp3"));
  });

  it("ignores the event of another sound", () => {
    const state = loading("a.mp3");
    expect(playbackReducer(state, { type: "playing", path: "b.mp3" })).toBe(
      state,
    );
  });

  it("ignores the event when nothing is loading", () => {
    expect(playbackReducer(IDLE, { type: "playing", path: "a.mp3" })).toBe(
      IDLE,
    );
    const state = failed("a.mp3");
    expect(playbackReducer(state, { type: "playing", path: "a.mp3" })).toBe(
      state,
    );
  });

  it("keeps a sound that already plays", () => {
    const state = playing("a.mp3");
    expect(playbackReducer(state, { type: "playing", path: "a.mp3" })).toBe(
      state,
    );
  });
});

describe("playbackReducer, ended", () => {
  it("goes back to idle when the playing sound ends", () => {
    expect(
      playbackReducer(playing("a.mp3"), { type: "ended", path: "a.mp3" }),
    ).toBe(IDLE);
  });

  it("goes back to idle when a loading sound ends", () => {
    expect(
      playbackReducer(loading("a.mp3"), { type: "ended", path: "a.mp3" }),
    ).toBe(IDLE);
  });

  it("ignores the end of a sound that was replaced", () => {
    const state = playing("b.mp3");
    expect(playbackReducer(state, { type: "ended", path: "a.mp3" })).toBe(
      state,
    );
  });

  it("keeps an error: the end of a sound does not hide it", () => {
    const state = failed("a.mp3");
    expect(playbackReducer(state, { type: "ended", path: "a.mp3" })).toBe(
      state,
    );
  });
});

describe("playbackReducer, error", () => {
  it("keeps the path and the message of a sound that fails while loading", () => {
    expect(
      playbackReducer(loading("a.mp3"), {
        type: "error",
        path: "a.mp3",
        message: "boom",
      }),
    ).toEqual(failed("a.mp3"));
  });

  it("keeps the error of a sound that fails while playing", () => {
    expect(
      playbackReducer(playing("a.mp3"), {
        type: "error",
        path: "a.mp3",
        message: "boom",
      }),
    ).toEqual(failed("a.mp3"));
  });

  it("keeps the first error: a second one changes nothing", () => {
    const state = failed("a.mp3");
    expect(
      playbackReducer(state, {
        type: "error",
        path: "a.mp3",
        message: "autre",
      }),
    ).toBe(state);
  });

  it("ignores the error of a sound that was replaced or stopped", () => {
    const state = playing("b.mp3");
    expect(
      playbackReducer(state, { type: "error", path: "a.mp3", message: "x" }),
    ).toBe(state);
    expect(
      playbackReducer(IDLE, { type: "error", path: "a.mp3", message: "x" }),
    ).toBe(IDLE);
  });
});

describe("playbackReducer, every way out stops", () => {
  const states: PlaybackState[] = [
    IDLE,
    loading("a.mp3"),
    playing("a.mp3"),
    failed("a.mp3"),
  ];

  it.each(["stop", "leave", "close"] as const)("%s ends everything", (type) => {
    for (const state of states) {
      expect(playbackReducer(state, { type })).toBe(IDLE);
    }
  });
});

describe("isListening", () => {
  it.each([
    [IDLE, "a.mp3", false],
    [loading("a.mp3"), "a.mp3", true],
    [playing("a.mp3"), "a.mp3", true],
    [playing("a.mp3"), "b.mp3", false],
    [loading("a.mp3"), "b.mp3", false],
    [failed("a.mp3"), "a.mp3", false],
  ])("%j for %s is %s", (state, path, expected) => {
    expect(isListening(state, path)).toBe(expected);
  });
});

describe("isActive", () => {
  it("is true while a sound loads or plays", () => {
    expect(isActive(loading("a.mp3"))).toBe(true);
    expect(isActive(playing("a.mp3"))).toBe(true);
  });

  it("is false when idle or in error", () => {
    expect(isActive(IDLE)).toBe(false);
    expect(isActive(failed("a.mp3"))).toBe(false);
  });
});
