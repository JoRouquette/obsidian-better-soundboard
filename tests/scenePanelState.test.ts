import { describe, expect, it } from "vitest";
import { scenePanelState } from "../util/sceneEdit";

const rain = { id: "s1", name: "Rain", paths: ["a.mp3"] };
const wind = { id: "s2", name: "Wind", paths: ["b.mp3", "c.mp3"] };

describe("scenePanelState", () => {
  it("says there is no scene when the data holds none", () => {
    expect(scenePanelState([], undefined, true)).toEqual({ kind: "none" });
    expect(scenePanelState([], "s1", true)).toEqual({ kind: "none" });
  });

  it("opens the first scene when none was chosen", () => {
    expect(scenePanelState([rain, wind], undefined, true)).toEqual({
      kind: "scene",
      scene: rain,
      fellBack: false,
      libraryReady: true,
    });
  });

  it("opens the chosen scene", () => {
    const state = scenePanelState([rain, wind], "s2", true);
    expect(state).toMatchObject({
      kind: "scene",
      scene: wind,
      fellBack: false,
    });
  });

  it("falls back to the first scene when the chosen one was deleted elsewhere, and says so", () => {
    const state = scenePanelState([rain, wind], "gone", true);
    expect(state).toMatchObject({ kind: "scene", scene: rain, fellBack: true });
  });

  it("carries the state of the library", () => {
    expect(scenePanelState([rain], "s1", false)).toMatchObject({
      libraryReady: false,
    });
  });
});
