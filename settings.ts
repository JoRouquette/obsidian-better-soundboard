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
import { tr, type LocaleSetting } from "./i18n";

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
  locale: LocaleSetting;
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
  locale: "system",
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
        heading: tr("settings.language"),
        items: [
          this.renderSetting(
            tr("settings.language.name"),
            tr("settings.language.desc"),
            (setting) => {
              this.addLanguageDropdown(setting);
            },
          ),
        ],
      },
      {
        type: "group",
        heading: tr("settings.library"),
        items: [
          this.helpSetting(),
          this.control(
            tr("settings.location.name"),
            "soundLibraryLocation",
            {
              type: "dropdown",
              options: {
                vault: tr("settings.location.vault"),
                external: tr("settings.location.external"),
              },
              disabled: !Platform.isDesktopApp,
            },
            tr("settings.location.desc"),
          ),
          this.validated("externalSoundFolderPath", externalLibraryVisible),
          this.renderSetting(
            tr("settings.external.name"),
            tr("settings.external.desc"),
            (setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText(tr("settings.external.button"))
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
            tr("settings.rootFiles.name"),
            "includeRootFiles",
            { type: "toggle" },
            tr("settings.rootFiles.desc"),
          ),
          this.validated("folders"),
          this.validated("extensions"),
        ],
      },
      {
        type: "group",
        heading: tr("settings.playback"),
        items: [
          this.validated("defaultFadeInMs"),
          this.validated("defaultFadeOutMs"),
          this.validated("stopAllFadeOutMs"),
          this.control(
            tr("settings.overlap.name"),
            "allowOverlap",
            { type: "toggle" },
            tr("settings.overlap.desc"),
          ),
          this.control(
            tr("settings.exclusive.name"),
            "exclusivePlayback",
            { type: "toggle" },
            tr("settings.exclusive.desc"),
          ),
          this.control(tr("settings.masterVolume"), "masterVolume", {
            type: "slider",
            min: 0,
            max: 1,
            step: 0.01,
          }),
          this.control(
            tr("settings.duckLevel.name"),
            "duckLevel",
            { type: "slider", min: 0, max: 1, step: 0.01 },
            tr("settings.duckLevel.desc"),
          ),
          this.control(
            tr("settings.threshold.name"),
            "mediaElementThresholdMB",
            { type: "slider", min: 0, max: 512, step: 1 },
            tr("settings.threshold.desc"),
          ),
          this.control(
            tr("settings.cache.name"),
            "maxAudioCacheMB",
            { type: "slider", min: 0, max: 2048, step: 16 },
            tr("settings.cache.desc"),
          ),
          this.control(
            tr("settings.ios.name"),
            "iosLockscreenCompatibilityMode",
            { type: "toggle" },
            tr("settings.ios.desc"),
          ),
        ],
      },
      {
        type: "group",
        heading: tr("settings.tags"),
        items: [
          this.renderSetting(
            tr("settings.manageTags"),
            tr("settings.manageTags.desc"),
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText(tr("settings.manageTags")).onClick(() => {
                  new TagsManagerModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.renderSetting(
            tr("settings.manageBands"),
            tr("settings.manageBands.desc"),
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText(tr("settings.manageBands")).onClick(() => {
                  new BandsManagerModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.renderSetting(
            tr("settings.tagSounds"),
            tr("settings.tagSounds.desc"),
            (setting) => {
              setting.addButton((button) =>
                button.setButtonText(tr("settings.tagSounds")).onClick(() => {
                  new SoundTaggingModal(this.app, this.plugin).open();
                }),
              );
            },
          ),
          this.control(
            tr("settings.replaceAmbience.name"),
            "replaceAmbience",
            { type: "toggle" },
            tr("settings.replaceAmbience.desc"),
          ),
        ],
      },
      {
        type: "group",
        heading: tr("settings.appearance"),
        items: [
          this.control(
            tr("settings.iconSize.name"),
            "noteIconSizePx",
            { type: "slider", min: 16, max: 128, step: 1 },
            tr("settings.iconSize.desc"),
          ),
        ],
      },
      {
        type: "group",
        heading: tr("settings.thumbnails"),
        items: [
          this.control(
            tr("settings.thumbFolder.name"),
            "thumbnailFolderEnabled",
            { type: "toggle" },
            tr("settings.thumbFolder.desc"),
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
      tr("settings.help"),
      tr("settings.help.desc"),
      (setting) => {
        setting.addButton((button) =>
          button.setButtonText(tr("settings.help.button")).onClick(() => {
            new HelpModal(this.app).open();
          }),
        );
      },
    );
  }

  /** The language names are written in their own language, so they are not translated. */
  private addLanguageDropdown(setting: Setting): void {
    setting.addDropdown((dd) => {
      dd.addOption("system", "System / Système");
      dd.addOption("en", "English");
      dd.addOption("fr", "Français");
      dd.setValue(this.plugin.settings.locale);
      dd.onChange((value) => {
        if (value !== "system" && value !== "en" && value !== "fr") return;
        void this.plugin.changeLanguage(value).then(() => {
          // Obsidian 1.13 reads the definitions again; older versions redraw the tab.
          const declarative = this as unknown as { update?: () => void };
          if (declarative.update) declarative.update();
          else this.renderLegacySettings();
        });
      });
    });
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();

    // Language
    new Setting(containerEl).setName(tr("settings.language")).setHeading();
    this.addLanguageDropdown(
      new Setting(containerEl)
        .setName(tr("settings.language.name"))
        .setDesc(tr("settings.language.desc")),
    );

    // Library
    new Setting(containerEl).setName(tr("settings.library")).setHeading();

    new Setting(containerEl)
      .setName(tr("settings.help"))
      .setDesc(tr("settings.help.desc"))
      .addButton((b) =>
        b.setButtonText(tr("settings.help.button")).onClick(() => {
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
      .setName(tr("settings.location.name"))
      .setDesc(
        tr("settings.location.desc"),
      )
      .addDropdown((dd) => {
        dd.addOption("vault", tr("settings.location.vault"));
        dd.addOption("external", tr("settings.location.external"));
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
      .setName(tr("settings.external.name"))
      .setDesc(
        tr("settings.external.desc"),
      )
      .addButton((b) =>
        b.setButtonText(tr("settings.external.button")).onClick(() => {
          void this.plugin.reloadLibrary();
        }),
      );

    externalReloadSetting.setDisabled(
      !Platform.isDesktopApp ||
        this.plugin.settings.soundLibraryLocation !== "external",
    );

    addField("rootFolder");

    new Setting(containerEl)
      .setName(tr("settings.rootFiles.name"))
      .setDesc(
        tr("settings.rootFiles.desc"),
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
    new Setting(containerEl).setName(tr("settings.playback")).setHeading();

    addField("defaultFadeInMs");
    addField("defaultFadeOutMs");
    addField("stopAllFadeOutMs");

    new Setting(containerEl)
      .setName(tr("settings.overlap.name"))
      .setDesc(
        tr("settings.overlap.desc"),
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.allowOverlap).onChange((v) => {
          this.plugin.settings.allowOverlap = v;
          void this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settings.exclusive.name"))
      .setDesc(
        tr("settings.exclusive.desc"),
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.exclusivePlayback).onChange((v) => {
          this.plugin.settings.exclusivePlayback = v;
          void this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName(tr("settings.masterVolume")).addSlider((s) =>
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
      .setName(tr("settings.duckLevel.name"))
      .setDesc(
        tr("settings.duckLevel.desc"),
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
      .setName(tr("settings.threshold.name"))
      .setDesc(
        tr("settings.threshold.descAlt"),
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
      .setName(tr("settings.cache.name"))
      .setDesc(
        tr("settings.cache.descAlt"),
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
      .setName(tr("settings.ios.nameAlt"))
      .setDesc(
        tr("settings.ios.desc"),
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
    new Setting(containerEl).setName(tr("settings.tags")).setHeading();

    new Setting(containerEl)
      .setName(tr("settings.manageTags"))
      .setDesc(
        tr("settings.manageTags.desc"),
      )
      .addButton((button) =>
        button.setButtonText(tr("settings.manageTags")).onClick(() => {
          new TagsManagerModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settings.manageBands"))
      .setDesc(
        tr("settings.manageBands.desc"),
      )
      .addButton((button) =>
        button.setButtonText(tr("settings.manageBands")).onClick(() => {
          new BandsManagerModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settings.tagSounds"))
      .setDesc(
        tr("settings.tagSounds.desc"),
      )
      .addButton((button) =>
        button.setButtonText(tr("settings.tagSounds")).onClick(() => {
          new SoundTaggingModal(this.app, this.plugin).open();
        }),
      );

    new Setting(containerEl)
      .setName(tr("settings.replaceAmbience.name"))
      .setDesc(
        tr("settings.replaceAmbience.desc"),
      )
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.replaceAmbience).onChange((v) => {
          this.plugin.settings.replaceAmbience = v;
          void this.plugin.saveSettings();
        }),
      );

    // Appearance
    new Setting(containerEl).setName(tr("settings.appearance")).setHeading();

    new Setting(containerEl)
      .setName(tr("settings.iconSize.name"))
      .setDesc(tr("settings.iconSize.desc"))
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
    new Setting(containerEl).setName(tr("settings.thumbnails")).setHeading();

    const thumbFolderSetting = addField("thumbnailFolderPath");

    thumbFolderSetting.setDisabled(
      !this.plugin.settings.thumbnailFolderEnabled,
    );

    new Setting(containerEl)
      .setName(tr("settings.thumbFolder.name"))
      .setDesc(
        tr("settings.thumbFolder.desc"),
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
