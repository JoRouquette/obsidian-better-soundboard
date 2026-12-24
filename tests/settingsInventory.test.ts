import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  PluginSettingTab: class {},
  Setting: class {},
}));
vi.mock("../ui/TagsManagerModal", () => ({ TagsManagerModal: class {} }));
vi.mock("../ui/BandsManagerModal", () => ({ BandsManagerModal: class {} }));
vi.mock("../ui/SoundTaggingModal", () => ({ SoundTaggingModal: class {} }));
vi.mock("../ui/settings/HelpModal", () => ({ default: class {} }));
vi.mock("../ui/settings/FolderSuggest", () => ({ default: class {} }));

import { DEFAULT_SETTINGS, type SoundboardSettings } from "../settings";
import {
  parseFolderList,
  validateExternalPath,
  validateExtensions,
  validateFadeMs,
  validateVaultFolder,
  type CheckedKey,
} from "../util/settingsValidation";

type Scope =
  | { scope: "lot" }
  | { scope: "hors-lot"; reason: string }
  | { scope: "interne"; reason: string };

const BOUNDED = "bounded slider: the control cannot hold a wrong value";
const TOGGLE = "toggle or choice: no free text";
const VIEW = "view layout, not a free text field: not part of this lot";
const STORED = "data kept by the plugin, not typed in the settings tab";

/** Every setting, and what this lot does with it. A new key makes this file fail until it is classified. */
const INVENTORY: Record<keyof SoundboardSettings, Scope> = {
  locale: { scope: "hors-lot", reason: TOGGLE },
  soundLibraryLocation: { scope: "hors-lot", reason: TOGGLE },
  externalSoundFolderPath: { scope: "lot" },
  rootFolder: { scope: "lot" },
  includeRootFiles: { scope: "hors-lot", reason: TOGGLE },
  folders: { scope: "lot" },
  extensions: { scope: "lot" },
  defaultFadeInMs: { scope: "lot" },
  defaultFadeOutMs: { scope: "lot" },
  stopAllFadeOutMs: { scope: "lot" },
  allowOverlap: { scope: "hors-lot", reason: TOGGLE },
  exclusivePlayback: { scope: "hors-lot", reason: TOGGLE },
  masterVolume: { scope: "hors-lot", reason: BOUNDED },
  duckLevel: { scope: "hors-lot", reason: BOUNDED },
  mediaElementThresholdMB: { scope: "hors-lot", reason: BOUNDED },
  soundTags: { scope: "interne", reason: STORED },
  bandVolumes: { scope: "interne", reason: STORED },
  userBands: { scope: "interne", reason: STORED },
  replaceAmbience: { scope: "hors-lot", reason: TOGGLE },
  ambienceFoldersMigrated: { scope: "interne", reason: STORED },
  simpleView: { scope: "hors-lot", reason: VIEW },
  folderViewModes: { scope: "interne", reason: STORED },
  tileSizingMode: { scope: "hors-lot", reason: VIEW },
  tileAspectRatioPreset: { scope: "hors-lot", reason: VIEW },
  tileHeightPx: { scope: "hors-lot", reason: VIEW },
  limitTileTitlesToOneLine: { scope: "hors-lot", reason: VIEW },
  noteIconSizePx: { scope: "hors-lot", reason: BOUNDED },
  toolbarFourFolders: { scope: "hors-lot", reason: VIEW },
  showAllFoldersOption: { scope: "hors-lot", reason: VIEW },
  maxAudioCacheMB: { scope: "hors-lot", reason: BOUNDED },
  iosLockscreenCompatibilityMode: { scope: "hors-lot", reason: TOGGLE },
  thumbnailFolderEnabled: { scope: "hors-lot", reason: TOGGLE },
  thumbnailFolderPath: { scope: "lot" },
  arrangementEnabled: { scope: "hors-lot", reason: VIEW },
  arrangementFirst: { scope: "hors-lot", reason: VIEW },
  arrangementSecond: { scope: "hors-lot", reason: VIEW },
  arrangementThird: { scope: "hors-lot", reason: VIEW },
  style: { scope: "interne", reason: STORED },
};

/** The keys as they were before this lot. None is added, removed or renamed (the saved data.json stays readable). */
const KEYS_BEFORE_THE_LOT = [
  "allowOverlap",
  "ambienceFoldersMigrated",
  "arrangementEnabled",
  "arrangementFirst",
  "arrangementSecond",
  "arrangementThird",
  "bandVolumes",
  "defaultFadeInMs",
  "defaultFadeOutMs",
  "duckLevel",
  "exclusivePlayback",
  "extensions",
  "externalSoundFolderPath",
  "folderViewModes",
  "folders",
  "includeRootFiles",
  "iosLockscreenCompatibilityMode",
  "limitTileTitlesToOneLine",
  "masterVolume",
  "maxAudioCacheMB",
  "mediaElementThresholdMB",
  "noteIconSizePx",
  "replaceAmbience",
  "rootFolder",
  "showAllFoldersOption",
  "simpleView",
  "soundLibraryLocation",
  "soundTags",
  "stopAllFadeOutMs",
  "style",
  "thumbnailFolderEnabled",
  "thumbnailFolderPath",
  "tileAspectRatioPreset",
  "tileHeightPx",
  "tileSizingMode",
  "toolbarFourFolders",
  "userBands",
].sort();

const LOT_KEYS: CheckedKey[] = [
  "defaultFadeInMs",
  "defaultFadeOutMs",
  "externalSoundFolderPath",
  "extensions",
  "folders",
  "rootFolder",
  "stopAllFadeOutMs",
  "thumbnailFolderPath",
];

describe("settings inventory", () => {
  it("keeps every key of the saved settings (none added, removed or renamed)", () => {
    // "locale" came later, with the translation of the interface.
    expect(Object.keys(DEFAULT_SETTINGS).sort()).toEqual(
      [...KEYS_BEFORE_THE_LOT, "locale"].sort(),
    );
  });

  it("classifies every key, and only the keys that exist", () => {
    expect(Object.keys(INVENTORY).sort()).toEqual(
      Object.keys(DEFAULT_SETTINGS).sort(),
    );
  });

  it("gives a reason to every key that is left out of the lot", () => {
    for (const [key, entry] of Object.entries(INVENTORY)) {
      if (entry.scope !== "lot") {
        expect(entry.reason.length, key).toBeGreaterThan(10);
      }
    }
  });

  it("covers exactly the free fields that have a check", () => {
    const inLot = Object.entries(INVENTORY)
      .filter(([, entry]) => entry.scope === "lot")
      .map(([key]) => key)
      .sort();
    expect(inLot).toEqual([...LOT_KEYS].sort());
  });
});

describe("the defaults pass their own checks", () => {
  const exists = () => true;

  it("accepts the default fades", () => {
    for (const key of [
      "defaultFadeInMs",
      "defaultFadeOutMs",
      "stopAllFadeOutMs",
    ] as const) {
      expect(validateFadeMs(String(DEFAULT_SETTINGS[key])).ok, key).toBe(true);
    }
  });

  it("accepts the default extensions, unchanged", () => {
    expect(validateExtensions(DEFAULT_SETTINGS.extensions.join(", "))).toEqual({
      ok: true,
      value: DEFAULT_SETTINGS.extensions,
    });
  });

  it("accepts the default folders and paths", () => {
    expect(parseFolderList(DEFAULT_SETTINGS.folders.join(", "))).toEqual({
      ok: true,
      value: DEFAULT_SETTINGS.folders,
    });
    expect(
      validateExternalPath(DEFAULT_SETTINGS.externalSoundFolderPath).ok,
    ).toBe(true);
    expect(
      validateVaultFolder(DEFAULT_SETTINGS.rootFolder, exists, true),
    ).toEqual({ ok: true, value: DEFAULT_SETTINGS.rootFolder });
    expect(
      validateVaultFolder(DEFAULT_SETTINGS.thumbnailFolderPath, exists, true)
        .ok,
    ).toBe(true);
  });
});
