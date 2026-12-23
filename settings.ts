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
import HelpModal from "./ui/settings/HelpModal";
import { FIELD_NOTES, fieldDescription } from "./ui/settings/settingNotes";
import { addValidatedField } from "./ui/settings/validatedField";
import type { CheckedKey } from "./util/settingsValidation";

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
          this.helpSetting(),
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
          this.validated("externalSoundFolderPath", externalLibraryVisible),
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
          this.validated("rootFolder"),
          this.control(
            "Include files directly in root",
            "includeRootFiles",
            { type: "toggle" },
            "If enabled, files directly in the root folder are listed (otherwise only in subfolders).",
          ),
          this.validated("folders"),
          this.validated("extensions"),
        ],
      },
      {
        type: "group",
        heading: "Playback",
        items: [
          this.validated("defaultFadeInMs"),
          this.validated("defaultFadeOutMs"),
          this.validated("stopAllFadeOutMs"),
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
          this.validated(
            "thumbnailFolderPath",
            () => this.plugin.settings.thumbnailFolderEnabled,
          ),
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

  /** A free text field with its checks, shared with the legacy rendering. */
  private validated(
    key: CheckedKey,
    visible?: boolean | (() => boolean),
  ): SettingDefinition {
    return this.renderSetting(
      FIELD_NOTES[key].name,
      fieldDescription(key),
      (setting) => {
        addValidatedField(setting, this.plugin, key, DEFAULT_SETTINGS[key]);
      },
      visible,
    );
  }

  private helpSetting(): SettingDefinition {
    return this.renderSetting(
      "Help",
      "What each free field accepts, with an example.",
      (setting) => {
        setting.addButton((button) =>
          button.setButtonText("Open help").onClick(() => {
            new HelpModal(this.app).open();
          }),
        );
      },
    );
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();

    // Library
    new Setting(containerEl).setName("Library").setHeading();

    new Setting(containerEl)
      .setName("Help")
      .setDesc("What each free field accepts, with an example.")
      .addButton((b) =>
        b.setButtonText("Open help").onClick(() => {
          new HelpModal(this.app).open();
        }),
      );

    const addField = (key: CheckedKey): Setting => {
      const setting = new Setting(containerEl)
        .setName(FIELD_NOTES[key].name)
        .setDesc(fieldDescription(key));
      addValidatedField(setting, this.plugin, key, DEFAULT_SETTINGS[key]);
      return setting;
    };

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

    // The path is checked and the library scanned once, when the field is left
    // (a partial path such as "C:\\" would walk a whole disk).
    externalFolderSetting = addField("externalSoundFolderPath");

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

    addField("rootFolder");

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

    addField("folders");
    addField("extensions");

    // Playback
    new Setting(containerEl).setName("Playback").setHeading();

    addField("defaultFadeInMs");
    addField("defaultFadeOutMs");
    addField("stopAllFadeOutMs");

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

    const thumbFolderSetting = addField("thumbnailFolderPath");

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
