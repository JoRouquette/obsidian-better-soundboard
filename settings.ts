import {
  App,
  Platform,
  PluginSettingTab,
  Setting,
  type SettingControl,
  type SettingDefinition,
  type SettingDefinitionItem,
} from "obsidian";
import type BetterSoundboardPlugin from "./main";
import type { SoundTag } from "./util/soundTags";
import {
  DEFAULT_BAND_VOLUMES,
  type BandVolumes,
  type UserBand,
} from "./util/bands";
import { TagsManagerModal } from "./ui/TagsManagerModal";
import { BandsManagerModal } from "./ui/BandsManagerModal";
import { SoundTaggingModal } from "./ui/SoundTaggingModal";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type SettingControlWithoutKey = DistributiveOmit<SettingControl, "key">;

export interface StyleCategorySettings {
  cardBg: string;
  cardBorder: string;
  tileBorder: string;
  buttonBg: string;
  buttonBorder: string;
  buttonColor: string;
}

export interface SoundboardStyleSettings {
  sounds: StyleCategorySettings;
  ambience: StyleCategorySettings;
  playlists: StyleCategorySettings;
}

export type ArrangementGroup = "sounds" | "ambience" | "playlists";

export type TileSizingMode = "fixed-height" | "aspect-ratio";
export type SoundLibraryLocation = "vault" | "external";

export interface SoundboardSettings {
  soundLibraryLocation: SoundLibraryLocation;
  externalSoundFolderPath: string;

  rootFolder: string; // e.g. "Soundbar"
  includeRootFiles: boolean; // false = only subfolders
  folders: string[]; // legacy fallback when rootFolder is empty
  extensions: string[];
  defaultFadeInMs: number;
  defaultFadeOutMs: number;
  stopAllFadeOutMs: number;
  allowOverlap: boolean;
  exclusivePlayback: boolean;
  masterVolume: number;
  /** Share of the master volume kept while the duck button is on. */
  duckLevel: number;
  mediaElementThresholdMB: number; // 0 disables MediaElement playback
  /** Sort tags created by the user: they find sounds and never change how they play. */
  soundTags: SoundTag[];
  /** Volume of each default band (music, ambience, effect). */
  bandVolumes: BandVolumes;
  /** Bands added by the user: each one has a type and a volume. */
  userBands: UserBand[];
  /** Starting an ambience from the sidebar stops the other ambiences. */
  replaceAmbience: boolean;
  /** The sounds under an "Ambience" folder received the Ambience tag (done once). */
  ambienceFoldersMigrated: boolean;
  simpleView: boolean; // global default: true = simple list
  folderViewModes: Record<string, "grid" | "simple">; // folderPath -> mode
  tileSizingMode: TileSizingMode; // fixed height or aspect ratio based sizing
  tileAspectRatioPreset: string; // e.g. "16:9"
  tileHeightPx: number; // tile height in px
  limitTileTitlesToOneLine: boolean; // truncate long tile titles with "..."
  noteIconSizePx: number; // max height for note button thumbnails in px
  toolbarFourFolders: boolean; // if true, show 4 folder dropdowns instead of 2
  showAllFoldersOption: boolean; // if false, hide "All folders" from toolbar dropdowns
  maxAudioCacheMB: number; // upper limit for decoded-audio cache in MB (0 = no caching)
  iosLockscreenCompatibilityMode: boolean; // force direct HTML audio playback without Web Audio routing

  thumbnailFolderEnabled: boolean; // if enabled, thumbnails are looked up in a dedicated folder
  thumbnailFolderPath: string; // vault path to the thumbnail folder

  // Arrangement
  arrangementEnabled: boolean;
  arrangementFirst: ArrangementGroup | "default";
  arrangementSecond: ArrangementGroup | "default";
  arrangementThird: ArrangementGroup | "default";

  // Styles
  style: SoundboardStyleSettings;
}

export const DEFAULT_SETTINGS: SoundboardSettings = {
  soundLibraryLocation: "vault",
  externalSoundFolderPath: "",

  rootFolder: "Soundbar",
  includeRootFiles: false,
  folders: ["TTRPG Sounds"],
  extensions: ["mp3", "ogg", "wav", "m4a", "flac"],
  defaultFadeInMs: 3000,
  defaultFadeOutMs: 3000,
  stopAllFadeOutMs: 400,
  allowOverlap: true,
  exclusivePlayback: false,
  masterVolume: 1,
  duckLevel: 0.3,
  mediaElementThresholdMB: 25,
  soundTags: [],
  bandVolumes: { ...DEFAULT_BAND_VOLUMES },
  userBands: [],
  replaceAmbience: true,
  ambienceFoldersMigrated: false,
  simpleView: false,
  folderViewModes: {},
  tileSizingMode: "fixed-height",
  tileAspectRatioPreset: "16:9",
  tileHeightPx: 100,
  limitTileTitlesToOneLine: false,
  noteIconSizePx: 40,
  toolbarFourFolders: false,
  showAllFoldersOption: true,
  maxAudioCacheMB: 512, // default 512 MB of decoded audio
  iosLockscreenCompatibilityMode: false,

  thumbnailFolderEnabled: false,
  thumbnailFolderPath: "",

  arrangementEnabled: false,
  arrangementFirst: "default",
  arrangementSecond: "default",
  arrangementThird: "default",

  style: {
    sounds: {
      cardBg: "",
      cardBorder: "",
      tileBorder: "",
      buttonBg: "",
      buttonBorder: "",
      buttonColor: "",
    },
    ambience: {
      cardBg: "",
      cardBorder: "",
      tileBorder: "",
      buttonBg: "",
      buttonBorder: "",
      buttonColor: "",
    },
    playlists: {
      cardBg: "",
      cardBorder: "",
      tileBorder: "",
      buttonBg: "",
      buttonBorder: "",
      buttonColor: "",
    },
  },
};

export class SoundboardSettingTab extends PluginSettingTab {
  plugin: BetterSoundboardPlugin;

  constructor(app: App, plugin: BetterSoundboardPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const externalLibraryVisible = () =>
      this.plugin.settings.soundLibraryLocation === "external";

    return [
      {
        type: "group",
        heading: "Library",
        items: [
          this.control(
            "Sound library location",
            "soundLibraryLocation",
            {
              type: "dropdown",
              options: {
                vault: "Inside this vault",
                external: "External folder (desktop only)",
              },
              disabled: !Platform.isDesktopApp,
            },
            "Choose whether sounds are read from this vault or from a shared external folder. External folders are available on desktop only.",
          ),
          {
            ...this.control(
              "External sound folder",
              "externalSoundFolderPath",
              {
                type: "text",
                placeholder: "D:\\TTRPG Audio",
                disabled: !Platform.isDesktopApp,
              },
              "Absolute desktop path to the shared audio library. Use the Reload audio list command after changing files outside Obsidian.",
            ),
            visible: externalLibraryVisible,
          },
          this.renderSetting(
            "Load / reload external sound library",
            "Loads the configured external folder once. Use this after changing the path or after adding files outside Obsidian.",
            (setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText("Load external library")
                  .setDisabled(
                    !Platform.isDesktopApp ||
                      this.plugin.settings.soundLibraryLocation !== "external",
                  )
                  .onClick(() => {
                    void this.plugin.rescan();
                  }),
              );
            },
            externalLibraryVisible,
          ),
          this.control(
            "Root folder",
            "rootFolder",
            {
              type: "text",
              placeholder: "Soundbar",
            },
            "Only subfolders under this folder are listed as options.",
          ),
          this.control(
            "Include files directly in root",
            "includeRootFiles",
            { type: "toggle" },
            "If enabled, files directly in the root folder are listed (otherwise only in subfolders).",
          ),
          this.commaSeparatedSetting(
            "Folders (legacy, comma separated)",
            "folders",
            "Used only when the root folder is empty.",
            "TTRPG Sounds",
          ),
          this.commaSeparatedSetting(
            "Allowed extensions",
            "extensions",
            "E.g., mp3, ogg, wav, m4a, flac.",
            "mp3, ogg, wav",
            (value) =>
              value
                .split(",")
                .map((extension) =>
                  extension.trim().replace(/^\./, "").toLowerCase(),
                )
                .filter(Boolean),
          ),
        ],
      },
      {
        type: "group",
        heading: "Playback",
        items: [
          this.control("Fade in (ms)", "defaultFadeInMs", {
            type: "number",
            min: 0,
            step: 1,
          }),
          this.control("Fade out (ms)", "defaultFadeOutMs", {
            type: "number",
            min: 0,
            step: 1,
          }),
          this.control(
            "Stop all fade out (ms)",
            "stopAllFadeOutMs",
            { type: "number", min: 0, step: 1 },
            "Fade out of the Stop all button, kept short so that it cuts the sounds quickly.",
          ),
          this.control(
            "Allow retrigger overlap",
            "allowOverlap",
            { type: "toggle" },
            "Allow the same sound to play multiple times at once. Disable this to prevent stacking the same file by repeated clicks.",
          ),
          this.control(
            "Exclusive playback",
            "exclusivePlayback",
            { type: "toggle" },
            "When starting a new sound or playlist, fade out all currently playing sounds first. Useful if you want only one track at a time.",
          ),
          this.control("Master volume", "masterVolume", {
            type: "slider",
            min: 0,
            max: 1,
            step: 0.01,
          }),
          this.control(
            "Duck level",
            "duckLevel",
            { type: "slider", min: 0, max: 1, step: 0.01 },
            "Share of the master volume kept while the duck button of the sidebar is on.",
          ),
          this.control(
            "Threshold for faster large-file audio playback (mb)",
            "mediaElementThresholdMB",
            { type: "slider", min: 0, max: 512, step: 1 },
            "Files larger than this threshold are played via the HTMLAudioElement for faster startup without full decoding. Set to 0 to disable.",
          ),
          this.control(
            "Decoded audio cache",
            "maxAudioCacheMB",
            { type: "slider", min: 0, max: 2048, step: 16 },
            "Upper limit in megabytes for in-memory decoded audio buffers. 0 disables caching (minimal RAM, more decoding).",
          ),
          this.control(
            "iPad/iPhone lock-screen compatibility mode",
            "iosLockscreenCompatibilityMode",
            { type: "toggle" },
            "This can help if sounds become silent after screen lock. Applies to newly started sounds.",
          ),
        ],
      },
      {
        type: "group",
        heading: "Tags",
        items: [
          this.renderSetting(
            "Manage tags",
            "Create the tags that sort the sounds. A tag has no type and no volume.",
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText("Manage tags").onClick(() => {
                  new TagsManagerModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.renderSetting(
            "Manage bands",
            "Add bands to the three default ones (music, ambience, effect): each has a type and a volume.",
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText("Manage bands").onClick(() => {
                  new BandsManagerModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.renderSetting(
            "Tag the sounds",
            "Give each sound its tags and its band. You can also right click a sound in the sidebar.",
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText("Tag the sounds").onClick(() => {
                  new SoundTaggingModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.control(
            "Replace the other ambiences",
            "replaceAmbience",
            { type: "toggle" },
            "Starting an ambience from the sidebar fades out the other ambiences. Music and effects are left alone.",
          ),
        ],
      },
      {
        type: "group",
        heading: "Appearance",
        items: [
          this.control(
            "Note button icon size (px)",
            "noteIconSizePx",
            { type: "slider", min: 16, max: 128, step: 1 },
            "Height of images used in note buttons.",
          ),
        ],
      },
      {
        type: "group",
        heading: "Thumbnails",
        items: [
          this.control(
            "Use shared thumbnail folder",
            "thumbnailFolderEnabled",
            { type: "toggle" },
            "If enabled, the plugin looks for thumbnails in the shared folder instead of next to audio files.",
          ),
          {
            ...this.control(
              "Thumbnail folder path",
              "thumbnailFolderPath",
              {
                type: "text",
                placeholder: "Soundbar/_thumbnails",
              },
              "Vault path to the folder containing thumbnails. When enabled, thumbnails are looked up only in this folder (by matching base filename).",
            ),
            visible: () => this.plugin.settings.thumbnailFolderEnabled,
          },
        ],
      },
    ];
  }

  /**
   * Declarative controls automatically persist through this method.
   * Keep all existing imperative side effects centralised here.
   */
  override async setControlValue(key: string, value: unknown): Promise<void> {
    const settings = this.plugin.settings as unknown as Record<string, unknown>;

    if (
      key === "rootFolder" ||
      key === "externalSoundFolderPath" ||
      key === "thumbnailFolderPath"
    ) {
      settings[key] = typeof value === "string" ? value.trim() : value;
    } else {
      settings[key] = value;
    }

    await this.plugin.saveSettings();

    switch (key) {
      case "masterVolume":
      case "duckLevel":
        this.plugin.applyMasterVolume();
        break;
      case "mediaElementThresholdMB":
        this.plugin.engine?.setMediaElementThresholdMB(
          this.plugin.settings.mediaElementThresholdMB,
        );
        break;
      case "maxAudioCacheMB":
        this.plugin.engine?.setCacheLimitMB(
          this.plugin.settings.maxAudioCacheMB,
        );
        break;
      case "iosLockscreenCompatibilityMode":
        this.plugin.engine?.setIOSLockscreenCompatibilityMode(
          this.plugin.settings.iosLockscreenCompatibilityMode,
        );
        break;
    }

    const requiresRescan = new Set([
      "soundLibraryLocation",
      "externalSoundFolderPath",
      "rootFolder",
      "includeRootFiles",
      "folders",
      "extensions",
      "thumbnailFolderEnabled",
      "thumbnailFolderPath",
    ]);
    const requiresViewRefresh = new Set([
      "toolbarFourFolders",
      "showAllFoldersOption",
      "simpleView",
      "tileSizingMode",
      "tileAspectRatioPreset",
      "tileHeightPx",
      "limitTileTitlesToOneLine",
      "noteIconSizePx",
      "arrangementEnabled",
      "arrangementFirst",
      "arrangementSecond",
      "arrangementThird",
      "thumbnailFolderEnabled",
      "thumbnailFolderPath",
    ]);

    if (requiresRescan.has(key)) {
      await this.plugin.rescan();
      this.plugin.refreshViews();
      this.updateDeclarativeSettings();
      return;
    }

    if (requiresViewRefresh.has(key)) {
      this.plugin.refreshViews();
    }
  }

  private updateDeclarativeSettings(): void {
    const declarativeTab = this as unknown as { update?: () => void };
    declarativeTab.update?.();
  }

  private control(
    name: string,
    key: keyof SoundboardSettings,
    control: SettingControlWithoutKey,
    desc?: string,
  ): SettingDefinition {
    return {
      name,
      desc,
      control: {
        ...control,
        key,
      } as SettingControl,
    };
  }

  private renderSetting(
    name: string,
    desc: string,
    render: (setting: Setting) => void,
    visible?: boolean | (() => boolean),
  ): SettingDefinition {
    return {
      name,
      desc,
      visible,
      render: (setting) => {
        render(setting);
      },
    };
  }

  private commaSeparatedSetting(
    name: string,
    key: "folders" | "extensions",
    desc: string,
    placeholder: string,
    parse: (value: string) => string[] = (value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
  ): SettingDefinition {
    return this.renderSetting(name, desc, (setting) => {
      setting.addText((text) =>
        text
          .setPlaceholder(placeholder)
          .setValue(this.plugin.settings[key].join(", "))
          .onChange((value) => {
            void this.setControlValue(key, parse(value));
          }),
      );
    });
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();

    // Library
    new Setting(containerEl).setName("Library").setHeading();

    let externalFolderSetting: Setting | undefined;
    let externalReloadSetting: Setting | undefined;

    new Setting(containerEl)
      .setName("Sound library location")
      .setDesc(
        "Choose whether sounds are read from this vault or from a shared external folder. External folders are available on desktop only.",
      )
      .addDropdown((dd) => {
        dd.addOption("vault", "Inside this vault");
        dd.addOption("external", "External folder (desktop only)");
        dd.setValue(this.plugin.settings.soundLibraryLocation);
        dd.setDisabled(!Platform.isDesktopApp);
        dd.onChange((v) => {
          if (v !== "vault" && v !== "external") return;

          this.plugin.settings.soundLibraryLocation = v;
          externalFolderSetting?.setDisabled(
            !Platform.isDesktopApp || v !== "external",
          );
          externalReloadSetting?.setDisabled(
            !Platform.isDesktopApp || v !== "external",
          );

          void this.plugin.saveSettings();
          this.plugin.requestRescan();
        });
      });

    externalFolderSetting = new Setting(containerEl)
      .setName("External sound folder")
      .setDesc(
        "Absolute desktop path to the shared audio library. The library reloads when the path changes; use the reload audio list command after changing files outside Obsidian.",
      )
      .addText((ti) => {
        let changed = false;
        ti.setPlaceholder("D:\\TTRPG Audio")
          .setValue(this.plugin.settings.externalSoundFolderPath)
          .onChange((v) => {
            this.plugin.settings.externalSoundFolderPath = v.trim();
            changed = true;
            void this.plugin.saveSettings();
          });
        // Scan once the path is complete, not on every keystroke (a partial
        // path such as "C:\\" would walk a whole disk).
        ti.inputEl.addEventListener("blur", () => {
          if (!changed) return;
          changed = false;
          this.plugin.requestRescan();
        });
      });

    externalFolderSetting.setDisabled(
      !Platform.isDesktopApp ||
        this.plugin.settings.soundLibraryLocation !== "external",
    );

    externalReloadSetting = new Setting(containerEl)
      .setName("Load / reload external sound library")
      .setDesc(
        "Loads the configured external folder once. Use this after changing the path or after adding files outside Obsidian.",
      )
      .addButton((b) =>
        b.setButtonText("Load external library").onClick(() => {
          void this.plugin.reloadLibrary();
        }),
      );

    externalReloadSetting.setDisabled(
      !Platform.isDesktopApp ||
        this.plugin.settings.soundLibraryLocation !== "external",
    );

    new Setting(containerEl)
      .setName("Root folder")
      .setDesc("Only subfolders under this folder are listed as options.")
      .addText((ti) =>
        ti
          .setPlaceholder("Soundbar")
          .setValue(this.plugin.settings.rootFolder)
          .onChange((v) => {
            this.plugin.settings.rootFolder = v.trim();
            void this.plugin.saveSettings();
            this.plugin.requestRescan();
          }),
      );

    new Setting(containerEl)
      .setName("Include files directly in root")
      .setDesc(
        "If enabled, files directly in the root folder are listed (otherwise only in subfolders).",
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.includeRootFiles).onChange((v) => {
          this.plugin.settings.includeRootFiles = v;
          void this.plugin.saveSettings();
          void this.plugin.rescan();
        }),
      );

    new Setting(containerEl)
      .setName("Folders (legacy, comma separated)")
      .setDesc("Used only when the root folder is empty.")
      .addText((ti) =>
        ti.setValue(this.plugin.settings.folders.join(", ")).onChange((v) => {
          this.plugin.settings.folders = v
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          void this.plugin.saveSettings();
          this.plugin.requestRescan();
        }),
      );

    new Setting(containerEl)
      .setName("Allowed extensions")
      .setDesc("E.g., mp3, ogg, wav, m4a, flac.")
      .addText((ti) =>
        ti
          .setValue(this.plugin.settings.extensions.join(", "))
          .onChange((v) => {
            this.plugin.settings.extensions = v
              .split(",")
              .map((s) => s.trim().replace(/^\./, ""))
              .filter(Boolean);
            void this.plugin.saveSettings();
            this.plugin.requestRescan();
          }),
      );

    // Playback
    new Setting(containerEl).setName("Playback").setHeading();

    new Setting(containerEl).setName("Fade in (ms)").addText((ti) =>
      ti
        .setValue(String(this.plugin.settings.defaultFadeInMs))
        .onChange((v) => {
          const n = Number(v);
          if (!Number.isNaN(n)) this.plugin.settings.defaultFadeInMs = n;
          void this.plugin.saveSettings();
        }),
    );

    new Setting(containerEl).setName("Fade out (ms)").addText((ti) =>
      ti
        .setValue(String(this.plugin.settings.defaultFadeOutMs))
        .onChange((v) => {
          const n = Number(v);
          if (!Number.isNaN(n)) this.plugin.settings.defaultFadeOutMs = n;
          void this.plugin.saveSettings();
        }),
    );

    new Setting(containerEl)
      .setName("Stop all fade out (ms)")
      .setDesc(
        "Fade out of the Stop all button, kept short so that it cuts the sounds quickly.",
      )
      .addText((ti) =>
        ti
          .setValue(String(this.plugin.settings.stopAllFadeOutMs))
          .onChange((v) => {
            const n = Number(v);
            if (!Number.isNaN(n)) this.plugin.settings.stopAllFadeOutMs = n;
            void this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Allow retrigger overlap")
      .setDesc(
        "Allow the same sound to play multiple times at once. Disable this to prevent stacking the same file by repeated clicks.",
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.allowOverlap).onChange((v) => {
          this.plugin.settings.allowOverlap = v;
          void this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName("Exclusive playback")
      .setDesc(
        "When starting a new sound or playlist, fade out all currently playing sounds first. Useful if you want only one track at a time.",
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.exclusivePlayback).onChange((v) => {
          this.plugin.settings.exclusivePlayback = v;
          void this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName("Master volume").addSlider((s) =>
      s
        .setLimits(0, 1, 0.01)
        .setValue(this.plugin.settings.masterVolume)
        .onChange((v) => {
          this.plugin.settings.masterVolume = v;
          this.plugin.applyMasterVolume();
          this.plugin.requestSave();
        }),
    );

    new Setting(containerEl)
      .setName("Duck level")
      .setDesc(
        "Share of the master volume kept while the duck button of the sidebar is on.",
      )
      .addSlider((s) =>
        s
          .setLimits(0, 1, 0.01)
          .setValue(this.plugin.settings.duckLevel)
          .onChange((v) => {
            this.plugin.settings.duckLevel = v;
            this.plugin.applyMasterVolume();
            this.plugin.requestSave();
          }),
      );

    new Setting(containerEl)
      .setName("Threshold for faster large-file audio playback (mb)")
      .setDesc(
        "Files larger than this threshold are played via the htmlaudioelement for faster startup without full decoding. Set to 0 to disable.",
      )
      .addSlider((s) =>
        s
          .setLimits(0, 512, 1)
          .setValue(this.plugin.settings.mediaElementThresholdMB)
          .onChange((v) => {
            this.plugin.settings.mediaElementThresholdMB = v;
            this.plugin.engine?.setMediaElementThresholdMB(v);
            void this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Decoded audio cache")
      .setDesc(
        "Upper limit in megabytes for in-memory decoded audio buffers. 0 Disables caching (minimal random access memory, more decoding).",
      )
      .addSlider((s) =>
        s
          .setLimits(0, 2048, 16)
          .setValue(this.plugin.settings.maxAudioCacheMB)
          .onChange((v) => {
            this.plugin.settings.maxAudioCacheMB = v;
            this.plugin.engine?.setCacheLimitMB(v);
            void this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Ipad/iphone lock-screen compatibility mode")
      .setDesc(
        "This can help if sounds become silent after screen lock. Applies to newly started sounds.",
      )
      .addToggle((tg) =>
        tg
          .setValue(this.plugin.settings.iosLockscreenCompatibilityMode)
          .onChange((v) => {
            this.plugin.settings.iosLockscreenCompatibilityMode = v;
            this.plugin.engine?.setIOSLockscreenCompatibilityMode(v);
            void this.plugin.saveSettings();
          }),
      );

    // Tags
    new Setting(containerEl).setName("Tags").setHeading();

    new Setting(containerEl)
      .setName("Manage tags")
      .setDesc(
        "Create the tags that sort the sounds. A tag has no type and no volume.",
      )
      .addButton((button) =>
        button.setButtonText("Manage tags").onClick(() => {
          new TagsManagerModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName("Manage bands")
      .setDesc(
        "Add bands to the three default ones (music, ambience, effect): each has a type and a volume.",
      )
      .addButton((button) =>
        button.setButtonText("Manage bands").onClick(() => {
          new BandsManagerModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName("Tag the sounds")
      .setDesc(
        "Give each sound its tags and its band. You can also right click a sound in the sidebar.",
      )
      .addButton((button) =>
        button.setButtonText("Tag the sounds").onClick(() => {
          new SoundTaggingModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName("Replace the other ambiences")
      .setDesc(
        "Starting an ambience from the sidebar fades out the other ambiences. Music and effects are left alone.",
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.replaceAmbience).onChange((v) => {
          this.plugin.settings.replaceAmbience = v;
          void this.plugin.saveSettings();
        }),
      );

    // Appearance
    new Setting(containerEl).setName("Appearance").setHeading();

    new Setting(containerEl)
      .setName("Note button icon size (px)")
      .setDesc("Height of images used in note buttons.")
      .addSlider((s) =>
        s
          .setLimits(16, 128, 1)
          .setValue(this.plugin.settings.noteIconSizePx)
          .onChange((v) => {
            this.plugin.settings.noteIconSizePx = v;
            this.plugin.applyCssVars();
            void this.plugin.saveSettings();
          }),
      );

    // Thumbnails
    new Setting(containerEl).setName("Thumbnails").setHeading();

    const thumbFolderSetting = new Setting(containerEl)
      .setName("Thumbnail folder path")
      .setDesc(
        "Vault path to the folder containing thumbnails. When enabled, thumbnails are looked up only in this folder (by matching base filename).",
      )
      .addText((ti) =>
        ti
          .setPlaceholder("Soundbar/_thumbnails")
          .setValue(this.plugin.settings.thumbnailFolderPath)
          .onChange((v) => {
            this.plugin.settings.thumbnailFolderPath = v.trim();
            void this.plugin.saveSettings();
            void this.plugin.rescan();
            this.plugin.refreshViews();
          }),
      );

    thumbFolderSetting.setDisabled(
      !this.plugin.settings.thumbnailFolderEnabled,
    );

    new Setting(containerEl)
      .setName("Use shared thumbnail folder")
      .setDesc(
        "If enabled, the plugin looks for thumbnails in the shared folder instead of next to audio files.",
      )
      .addToggle((tg) =>
        tg
          .setValue(this.plugin.settings.thumbnailFolderEnabled)
          .onChange((v) => {
            this.plugin.settings.thumbnailFolderEnabled = v;
            void this.plugin.saveSettings();
            thumbFolderSetting.setDisabled(!v);
            void this.plugin.rescan();
            this.plugin.refreshViews();
          }),
      );
  }
}
