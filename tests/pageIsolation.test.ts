import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The listening of the page is a plain audio element: it must not reach the
// audio engine, the dock or the audio folder.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = [
  "ui/page/IsolatedPlayer.ts",
  "ui/page/SoundDetail.ts",
  "ui/page/ScenePanel.ts",
  "ui/page/SceneSoundPicker.ts",
  "ui/page/UsagePanel.ts",
  "util/isolatedPlayback.ts",
  "util/soundClassification.ts",
];
const FORBIDDEN = [
  /from\s+["'][^"']*\/audio\//,
  /AudioEngine/,
  /DockController/,
];

describe("isolated listening of the page", () => {
  it.each(FILES)("%s does not touch the engine or the dock", (file) => {
    const path = join(ROOT, file);
    expect(existsSync(path)).toBe(true);
    const source = readFileSync(path, "utf8");
    for (const pattern of FORBIDDEN) {
      expect(source).not.toMatch(pattern);
    }
  });
});
