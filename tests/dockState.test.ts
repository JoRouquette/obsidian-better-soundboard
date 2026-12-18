import { describe, expect, it } from "vitest";
import {
  addEntry,
  applyEvent,
  applyEventWithInstances,
  clearEntries,
  closeEntry,
  hasEntry,
  loopAppliesNow,
  renameEntries,
  setLoop,
  setVolume,
  toggleAction,
  type DockEntry,
} from "../util/dockState";

function one(path = "a.mp3"): DockEntry[] {
  return addEntry([], { path, name: path });
}

describe("dockState", () => {
  it("adds a playing entry with default loop and volume", () => {
    const entries = one();
    expect(entries).toEqual([
      { path: "a.mp3", name: "a.mp3", state: "playing", loop: false, volume: 1, instances: 1 },
    ]);
    expect(hasEntry(entries, "a.mp3")).toBe(true);
    expect(hasEntry(entries, "b.mp3")).toBe(false);
  });

  it("never duplicates a sound and keeps its settings when added again", () => {
    let entries = setLoop(setVolume(one(), "a.mp3", 0.3), "a.mp3", true);
    entries = applyEvent(entries, { type: "stop", filePath: "a.mp3", reason: "ended" });
    entries = addEntry(entries, { path: "a.mp3", name: "a.mp3", volume: 1 });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ state: "playing", loop: true, volume: 0.3 });
  });

  it("clamps the volume and falls back to 1 for a non finite value", () => {
    expect(addEntry([], { path: "x", name: "x", volume: 4 })[0].volume).toBe(1);
    expect(setVolume(one(), "a.mp3", -2)[0].volume).toBe(0);
    expect(setVolume(one(), "a.mp3", Number.NaN)[0].volume).toBe(1);
  });

  it("closes one entry and empties the dock on request", () => {
    const entries = addEntry(one("a.mp3"), { path: "b.mp3", name: "b.mp3" });
    expect(closeEntry(entries, "a.mp3").map((e) => e.path)).toEqual(["b.mp3"]);
    expect(clearEntries()).toEqual([]);
  });

  it("follows pause, resume and stop events", () => {
    let entries = one();
    entries = applyEvent(entries, { type: "pause", filePath: "a.mp3" });
    expect(entries[0].state).toBe("paused");
    entries = applyEvent(entries, { type: "resume", filePath: "a.mp3" });
    expect(entries[0].state).toBe("playing");
    entries = applyEvent(entries, { type: "stop", filePath: "a.mp3", reason: "stopped" });
    expect(entries[0].state).toBe("stopped");
    entries = applyEvent(entries, { type: "start", filePath: "a.mp3" });
    expect(entries[0].state).toBe("playing");
  });

  it("keeps a finished sound in the dock as ended", () => {
    const entries = applyEvent(one(), { type: "stop", filePath: "a.mp3", reason: "ended" });
    expect(entries).toHaveLength(1);
    expect(entries[0].state).toBe("ended");
  });

  it("treats a stop without reason as stopped", () => {
    const entries = applyEvent(one(), { type: "stop", filePath: "a.mp3" });
    expect(entries[0].state).toBe("stopped");
  });

  it("ignores events for sounds that are not in the dock", () => {
    const entries = one();
    const next = applyEvent(entries, { type: "start", filePath: "other.mp3" });
    expect(next).toEqual(entries);
    expect(next).not.toBe(entries);
  });

  it("does not mutate its input", () => {
    const entries = one();
    const snapshot: DockEntry[] = structuredClone(entries);
    applyEvent(entries, { type: "pause", filePath: "a.mp3" });
    setLoop(entries, "a.mp3", true);
    closeEntry(entries, "a.mp3");
    expect(entries).toEqual(snapshot);
  });

  it("chooses the play/pause action from the state", () => {
    const base = one()[0];
    expect(toggleAction({ ...base, state: "playing" })).toBe("pause");
    expect(toggleAction({ ...base, state: "paused" })).toBe("resume");
    expect(toggleAction({ ...base, state: "stopped" })).toBe("restart");
    expect(toggleAction({ ...base, state: "ended" })).toBe("restart");
  });

  it("tells whether the loop button acts now or at the next start", () => {
    const base = one()[0];
    expect(loopAppliesNow({ ...base, state: "playing" })).toBe(true);
    expect(loopAppliesNow({ ...base, state: "paused" })).toBe(true);
    expect(loopAppliesNow({ ...base, state: "stopped" })).toBe(false);
    expect(loopAppliesNow({ ...base, state: "ended" })).toBe(false);
  });

  it("changes the loop of one row only, whatever its state", () => {
    const entries = addEntry(one("a.mp3"), { path: "b.mp3", name: "b.mp3" });
    const next = setLoop(entries, "b.mp3", true);
    expect(next.find((e) => e.path === "a.mp3")?.loop).toBe(false);
    expect(next.find((e) => e.path === "b.mp3")?.loop).toBe(true);
  });
});

describe("applyEventWithInstances", () => {
  it("counts the playbacks of a sound that overlaps itself", () => {
    let entries = one();
    entries = applyEventWithInstances(entries, { type: "start", filePath: "a.mp3" }, 2);
    expect(entries[0]).toMatchObject({ state: "playing", instances: 2 });
  });

  it("keeps the row playing while another playback of the sound runs", () => {
    const entries = applyEventWithInstances(
      one(),
      { type: "stop", filePath: "a.mp3", reason: "ended" },
      1,
    );
    expect(entries[0]).toMatchObject({ state: "playing", instances: 1 });
  });

  it("shows a paused row when the playbacks left are all paused", () => {
    const entries = applyEventWithInstances(
      one(),
      { type: "stop", filePath: "a.mp3", reason: "ended" },
      1,
      true,
    );
    expect(entries[0]).toMatchObject({ state: "paused", instances: 1 });
  });

  it("stops the row when no playback is left", () => {
    const ended = applyEventWithInstances(
      one(),
      { type: "stop", filePath: "a.mp3", reason: "ended" },
      0,
    );
    expect(ended[0]).toMatchObject({ state: "ended", instances: 0 });
    const stopped = applyEventWithInstances(
      one(),
      { type: "stop", filePath: "a.mp3", reason: "stopped" },
      0,
    );
    expect(stopped[0]).toMatchObject({ state: "stopped", instances: 0 });
  });

  it("follows pause and resume and ignores sounds that are not in the dock", () => {
    const paused = applyEventWithInstances(one(), { type: "pause", filePath: "a.mp3" }, 2);
    expect(paused[0]).toMatchObject({ state: "paused", instances: 2 });
    const other = applyEventWithInstances(one(), { type: "start", filePath: "z.mp3" }, 1);
    expect(other).toEqual(one());
  });

  it("treats a bad count as zero", () => {
    const entries = applyEventWithInstances(
      one(),
      { type: "stop", filePath: "a.mp3", reason: "stopped" },
      Number.NaN,
    );
    expect(entries[0]?.instances).toBe(0);
  });

  it("does not change the entries it receives", () => {
    const before = one();
    applyEventWithInstances(before, { type: "start", filePath: "a.mp3" }, 3);
    expect(before[0]?.instances).toBe(1);
  });
});

describe("renameEntries", () => {
  it("moves the row of a renamed sound and updates its name", () => {
    const entries = addEntry([], { path: "Fx/storm.mp3", name: "storm", volume: 0.4 });
    const next = renameEntries(entries, "Fx/storm.mp3", "Fx/thunder.ogg", false);
    expect(next).toEqual([{ ...entries[0], path: "Fx/thunder.ogg", name: "thunder" }]);
  });

  it("moves every row below a renamed folder", () => {
    const entries = addEntry(
      addEntry([], { path: "Fx/a.mp3", name: "a" }),
      { path: "Fx/sub/b.mp3", name: "b" },
    );
    const next = renameEntries(entries, "Fx", "Sounds", true);
    expect(next.map((e) => e.path)).toEqual(["Sounds/a.mp3", "Sounds/sub/b.mp3"]);
  });

  it("does not touch a similarly named sibling or a file when a folder is not meant", () => {
    const entries = addEntry([], { path: "Fx2/a.mp3", name: "a" });
    expect(renameEntries(entries, "Fx", "Sounds", true)).toEqual(entries);
    const file = addEntry([], { path: "Fx/a.mp3", name: "a" });
    expect(renameEntries(file, "Fx", "Sounds", false)).toEqual(file);
  });

  it("drops a row that would duplicate an existing one and never mutates its input", () => {
    const entries = addEntry(
      addEntry([], { path: "a.mp3", name: "a" }),
      { path: "b.mp3", name: "b" },
    );
    const snapshot: DockEntry[] = structuredClone(entries);
    const next = renameEntries(entries, "a.mp3", "b.mp3", false);
    expect(next.map((e) => e.path)).toEqual(["b.mp3"]);
    expect(entries).toEqual(snapshot);
  });

  it("returns a copy when nothing is renamed", () => {
    const entries = one();
    const next = renameEntries(entries, "a.mp3", "a.mp3", false);
    expect(next).toEqual(entries);
    expect(next).not.toBe(entries);
  });
});
