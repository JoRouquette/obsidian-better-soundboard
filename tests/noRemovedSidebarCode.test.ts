import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Garde-fou de la refonte de la sidebar : les anciens identifiants ne doivent pas revenir dans
// l'interface ni dans le point d'entrée du plugin.
const REMOVED = [
  "SoundboardView",
  "NowPlayingView",
  "VIEW_TYPE_BSB_NOWPLAYING",
  "PerSoundSettingsModal",
  "PlaylistSettingsModal",
  "StyleSettingsModal",
  "activateNowPlayingView",
  "updateVolumesForPlayingAmbience",
  "isSimpleViewForFolder",
  "setFolderViewMode",
  "nextInPlaylist",
  "getActivePlaylistPathForTrackPath",
  "setPlaylistPref",
  "getLoopEndTrimSecondsForPath",
  "getLoopDelaySecondsForPath",
  "crossfadeMs",
  "loopDelaySeconds",
  "isAmbiencePath",
  "ambienceVolume",
];
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

describe("code retiré par la refonte de la sidebar", () => {
  it("n'apparaît plus dans ui/, main.ts et settings.ts", () => {
    const files = [
      join(ROOT, "main.ts"),
      join(ROOT, "settings.ts"),
      ...listFiles(join(ROOT, "ui")),
    ].filter((file) => existsSync(file));
    const offenders = files.flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return REMOVED.filter((name) => new RegExp(`\\b${name}\\b`).test(text)).map(
        (name) => `${relative(ROOT, file)}: ${name}`,
      );
    });
    expect(offenders).toEqual([]);
  });

  it("n'a plus les fichiers des anciennes vues et modales", () => {
    const gone = [
      "ui/SoundboardView.ts",
      "ui/NowPlayingView.ts",
      "ui/PerSoundSettingsModal.ts",
      "ui/PlaylistSettingsModal.ts",
      "ui/StyleSettingsModal.ts",
    ];
    expect(gone.filter((file) => existsSync(join(ROOT, file)))).toEqual([]);
  });
});
