import {
  getLanguage,
  moment,
  requireApiVersion,
  MarkdownView,
  Notice,
  Platform,
  Plugin,
  TAbstractFile,
  TFile,
  TFolder,
  WorkspaceLeaf,
  addIcon,
} from "obsidian";
import { AudioEngine } from "./audio/AudioEngine";
import { ICON_SVGS } from "./util/iconSvg";
import PageView, { VIEW_TYPE_BSB_PAGE } from "./ui/page/PageView";
import SidebarView, {
  VIEW_TYPE_BSB_SOUNDBOARD,
} from "./ui/sidebar/SidebarView";
import { DockController } from "./ui/sidebar/DockController";
import { indexLibrary } from "./util/libraryIndex";
import { applyScenePaths, freeSceneName } from "./util/sceneEdit";
import { bandUsageCount, tagUsageCount } from "./util/usageSettings";
import {
  SoundboardSettings,
  DEFAULT_SETTINGS,
  SoundboardSettingTab,
} from "./settings";
import { LibraryModel, PlaylistInfo, buildLibrary } from "./util/fileDiscovery";
import type { PlaybackState } from "./util/isolatedPlayback";
import {
  findNotesLinking,
  isSoundBusy,
  renameSound,
  updateNotes,
  type NameContext,
  type NoteAccess,
  type NoteHit,
  type RenameOutcome,
} from "./util/renameSound";
import { QuickPlayModal, QuickPlayItem } from "./ui/QuickPlayModal";
import {
  deleteExternalFile,
  externalPathExists,
  getLibraryFileResourcePath,
  isExternalAudioFile,
  LibraryFile,
  readExternalFileText,
  resolveExternalChildPath,
  resolveExternalPath,
  writeExternalFileText,
} from "./util/externalFiles";
import {
  createJsonPlaylistDocument,
  JsonPlaylistDocument,
  parseJsonPlaylistDocument,
  stringifyJsonPlaylistDocument,
  toJsonPlaylistFileName,
} from "./util/jsonPlaylists";
import { RescanScheduler } from "./util/rescanScheduler";
import { DeferredWriter } from "./util/deferredWriter";
import {
  legacyAmbienceVolume,
  migrateAmbienceFolders,
} from "./util/legacyAmbience";
import {
  SCHEMA_VERSION,
  deepEqual,
  backupFileName,
  needsBackup,
  schemaVersionOf,
  toPersistedObject,
  pruneEmptyEntries,
  sanitizePersistedData,
} from "./util/persistedData";
import { singleFadeOutMs, startFadeInMs, stopAllFadeOutMs } from "./util/fades";
import {
  DUCK_RAMP_MS,
  effectiveMasterVolume,
  emergencyWindowMs,
  nextPauseStep,
  type PauseClick,
} from "./util/globalControls";
import { isSettingPathAffected, renameKeys } from "./util/prefKeys";
import {
  addScene,
  emptyCollections,
  pushRecent,
  removeScene,
  renameInCollections,
  renameScene,
  sceneOf,
  toggleFavorite,
  type Collections,
  type Scene,
} from "./util/collections";
import { SceneSuggestModal } from "./ui/SceneSuggestModal";
import {
  RescanFilterConfig,
  VaultChangeKind,
  shouldRescanForChange,
} from "./util/rescanFilter";
import { JsonPlaylistEditorModal } from "./ui/JsonPlaylistEditorModal";
import { NoteButtonDesignerModal } from "./ui/NoteButtonDesignerModal";
import {
  ambiencesToReplace,
  keepKnownTags,
  type SoundTag,
  type TagType,
} from "./util/soundTags";
import {
  activeBand,
  categoryOf,
  effectiveVolume,
  keepKnownBands,
  pathsInBand,
  setBandVolume,
  type BandVolumes,
  type UserBand,
} from "./util/bands";
import { setLocale, tr, type LocaleSetting, trn } from "./i18n";

interface SoundPrefs {
  loop?: boolean;
  volume?: number;
  /** Ids of the sort tags of the sound. */
  tags?: string[];
  /** Default band of the sound; absent means an effect. */
  band?: TagType;
  /** Id of a band added by the user that replaces the default band. */
  overwrite?: string;
}

interface PlaylistPrefs {
  loop?: boolean;
  shuffle?: boolean;
  randomSingleTrackLoop?: boolean;
  volume?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
}

export interface SaveJsonPlaylistOptions {
  existingPlaylistPath?: string;
  parentFolder: string;
  name: string;
  tracks: string[];
  coverPath?: string;
}

interface DurationEntry {
  seconds: number;
  mtime: number;
  size: number;
}

interface DurationJob {
  file: LibraryFile;
  callbacks: Set<(seconds: number) => void>;
  loading: boolean;
}

interface PersistedData {
  schemaVersion?: number;
  settings?: SoundboardSettings;
  soundPrefs?: Record<string, SoundPrefs>;
  playlistPrefs?: Record<string, PlaylistPrefs>;
  durations?: Record<string, DurationEntry>;
  collections?: Collections;
}

interface PlaylistRuntimeState {
  path: string;
  indices: number[]; // selected track indices (0-based)
  position: number; // index into indices[]
  requestToken: number; // invalidates stale async playlist actions
  handle?: {
    id: string;
    stop: (opts?: { fadeOutMs?: number }) => Promise<void> | void;
  };
  active: boolean;
  currentTrackPath?: string;
}

interface SoundboardControlsAction {
  id: string;
  name: string;
  icon: string;
  group: string;
  description?: string;
  available: boolean;
  active?: boolean;
}

interface SoundboardControlsApi {
  apiVersion: 1;
  providerId: string;
  providerName: string;
  getActions(): SoundboardControlsAction[];
  executeAction(actionId: string): Promise<void>;
  onActionsChanged?(callback: () => void): () => void;
}

interface NoteButtonPresentation {
  imagePath?: string;
  imageSizePx?: number;
}

// Convert unknown thrown values into a usable Error without relying on "[object Object]" stringification.
function unknownToError(
  err: unknown,
  fallbackMessage = tr("error.unknown"),
): Error {
  if (err instanceof Error) return err;

  if (typeof err === "string") return new Error(err);

  if (
    typeof err === "number" ||
    typeof err === "boolean" ||
    typeof err === "bigint"
  ) {
    return new Error(String(err));
  }

  if (typeof err === "symbol") {
    return new Error(err.description ?? err.toString());
  }

  // Some APIs throw objects that contain a "message" but are not instanceof Error.
  if (typeof err === "object" && err !== null) {
    const maybeMsg = (err as { message?: unknown }).message;
    if (typeof maybeMsg === "string" && maybeMsg.trim()) {
      return new Error(maybeMsg);
    }
  }

  if (err == null) return new Error(fallbackMessage);

  try {
    const json = JSON.stringify(err);
    if (json && json !== "{}") return new Error(json);
  } catch {
    // Ignore JSON conversion failures.
  }

  return new Error(fallbackMessage);
}

function hasSetLibrary(
  v: unknown,
): v is { setLibrary: (lib: LibraryModel) => void } {
  return (
    !!v &&
    typeof v === "object" &&
    typeof (v as Record<string, unknown>)["setLibrary"] === "function"
  );
}

export default class BetterSoundboardPlugin extends Plugin {
  settings!: SoundboardSettings;
  soundPrefs: Record<string, SoundPrefs> = {};
  playlistPrefs: Record<string, PlaylistPrefs> = {};
  durations: Record<string, DurationEntry> = {};
  /** Favourites, recent sounds, scenes and the sounds kept in the dock. */
  private collections: Collections = emptyCollections();
  private readonly sceneCommandIds = new Set<string>();

  engine!: AudioEngine;
  library: LibraryModel = { topFolders: [], byFolder: {}, allSingles: [] };
  /** The rows of the dock and the rules that start them: one for every open view. */
  dockController!: DockController;
  private libraryFiles = new Map<string, LibraryFile>();
  private engineDockUnsub?: () => void;

  // Playlist runtime state
  private playlistStates = new Map<string, PlaylistRuntimeState>();
  private playIdToPlaylist = new Map<string, string>();
  private controlsActionListeners = new Set<() => void>();
  private duckActive = false;
  private lockActive = false;
  private lastPauseClick?: PauseClick;
  private playbackStopGeneration = 0;

  // Note buttons inside markdown documents
  private noteButtons = new Set<HTMLButtonElement>();
  private engineNoteUnsub?: () => void;

  // Coalesces vault events and settings changes into at most one rescan at a time.
  private readonly rescanScheduler = new RescanScheduler(
    () => this.rescan(),
    {
      setTimeout: (cb, ms) => window.setTimeout(cb, ms),
      clearTimeout: (handle) => window.clearTimeout(handle as number),
      now: () => Date.now(),
    },
    {
      delayMs: 300,
      maxWaitMs: 1500,
      onError: (err) => console.error("Better Soundboard: rescan failed:", err),
    },
  );
  private rescanRequestId = 0;
  private unloaded = false;

  // Serialised writes of data.json: deferred for high-frequency changes
  // (volume sliders, measured durations), immediate for everything else.
  private readonly persistWriter = new DeferredWriter(
    () => this.persistNow(),
    {
      setTimeout: (cb, ms) => window.setTimeout(cb, ms),
      clearTimeout: (handle) => window.clearTimeout(handle as number),
      now: () => Date.now(),
    },
    {
      delayMs: 2000,
      onError: (err) => {
        this.lastWriteFailed = true;
        console.error("Better Soundboard: could not save data.json:", err);
        this.noticeOnce(
          "save-error",
          tr("notice.saveFailed"),
        );
      },
    },
  );
  /** True when the last write of data.json failed; a later successful write clears it. */
  private lastWriteFailed = false;
  /** Version of the data.json layout (never lowered below what the file had). */
  private schemaVersion = SCHEMA_VERSION;
  /** Top-level keys of data.json written by another version, written back untouched. */
  private unknownDataKeys: Record<string, unknown> = {};
  private legacyFolderRule = false;
  /** The copy of an older data.json failed: nothing is written, so the old file is not lost. */
  private writeBlocked = false;

  /** False until the first scan has completed, so views keep their saved folder selection. */
  libraryLoaded = false;
  // Error messages already shown as a Notice since the last successful rescan.
  private shownRescanErrors = new Set<string>();

  // Duration metadata loading queue
  private pendingDuration = new Map<string, DurationJob>();
  private currentDurationLoads = 0;
  private readonly maxConcurrentDurationLoads = 3;

  // Remember the last active MarkdownView so buttons can be inserted
  // even when the user currently focuses the soundboard sidebar.
  private lastMarkdownView: MarkdownView | null = null;

  /**
   * Public provider interface for “TTRPG Tools – Controls”.
   * Controls therefore does not access internal views, settings,
   * or playback details of this plugin.
   */

  controlsApi: SoundboardControlsApi = {
    apiVersion: 1,
    providerId: "better-soundboard",
    providerName: "Better Soundboard",
    getActions: () => this.getControlsActions(),
    executeAction: async (actionId) => {
      await this.executeControlsAction(actionId);
    },
    onActionsChanged: (callback) => {
      this.controlsActionListeners.add(callback);
      return () => this.controlsActionListeners.delete(callback);
    },
  };

  async onload() {
    for (const [id, svg] of Object.entries(ICON_SVGS)) addIcon(id, svg);
    this.applyLocale("system");
    await this.loadAll();
    this.applyCssVars();

    this.engine = new AudioEngine(this.app);
    this.applyMasterVolume();
    this.engine.setMediaElementThresholdMB(
      this.settings.mediaElementThresholdMB,
    );
    this.engine.setCacheLimitMB(this.settings.maxAudioCacheMB);
    this.engine.setIOSLockscreenCompatibilityMode(
      this.settings.iosLockscreenCompatibilityMode,
    );

    // One dock for every view: the engine tells it once, each open view draws it.
    this.dockController = new DockController({
      plugin: this,
      file: (path) => this.libraryFiles.get(path),
      hasLibrary: () => this.libraryFiles.size > 0,
      notify: (message) => {
        new Notice(message);
      },
    });
    this.engineDockUnsub = this.engine.on((e) =>
      this.dockController.handleEvent(e),
    );

    // Track the last active MarkdownView.
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        const view = leaf?.view;
        if (view instanceof MarkdownView) {
          this.lastMarkdownView = view;
        }
      }),
    );
    const current = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (current) this.lastMarkdownView = current;

    // Keep note buttons and playlist state in sync with engine events.
    this.engineNoteUnsub = this.engine.on((e) => {
      if (e.type === "stop") {
        const playlistPath = this.playIdToPlaylist.get(e.id);
        if (playlistPath) {
          this.playIdToPlaylist.delete(e.id);
          const st = this.playlistStates.get(playlistPath);

          if (e.reason === "ended") {
            void this.onPlaylistTrackEndedNaturally(playlistPath);
          } else if (st) {
            st.handle = undefined;
            st.active = false;
            st.currentTrackPath = undefined;
          }
        }
      }
      this.updateNoteButtonsPlayingState();
      this.notifyControlsActionStateChanged();
    });

    // Views
    this.registerView(
      VIEW_TYPE_BSB_SOUNDBOARD,
      (leaf: WorkspaceLeaf) => new SidebarView(leaf, this),
    );

    // The setup page is registered everywhere so that a synced layout never shows an unknown view.
    this.registerView(
      VIEW_TYPE_BSB_PAGE,
      (leaf: WorkspaceLeaf) => new PageView(leaf, this),
    );

    // The Now Playing view no longer exists: close the tabs saved in earlier workspaces.
    this.app.workspace.onLayoutReady(() => {
      this.app.workspace.detachLeavesOfType("bsb-nowplaying");
    });

    // Ribbon + commands
    this.addRibbonIcon("music", tr("command.openSoundboard"), () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-soundboard-view",
      name: tr("command.openView"),
      callback: () => {
        void this.activateView();
      },
    });

    this.addCommand({
      id: "open-setup-page",
      name: tr("command.openSetup"),
      checkCallback: (checking: boolean) => {
        if (!Platform.isDesktop) return false;
        if (!checking) void this.activatePageView();
        return true;
      },
    });

    this.addCommand({
      id: "stop-all-sounds",
      name: tr("command.stopAll"),
      callback: () => {
        if (this.lockActive) {
          new Notice(tr("notice.lockStopAll"));
          return;
        }
        // The command keeps the default fade; only the sidebar button uses the short one.
        void this.stopAllPlayback(this.settings.defaultFadeOutMs);
      },
    });

    this.addCommand({
      id: "toggle-duck",
      name: tr("command.toggleDuck"),
      callback: () => {
        this.toggleDuck();
      },
    });

    this.addCommand({
      id: "toggle-lock",
      name: tr("command.toggleLock"),
      callback: () => {
        this.toggleLock();
      },
    });

    this.addCommand({
      id: "launch-scene",
      name: tr("command.launchScene"),
      callback: () => {
        if (this.collections.scenes.length === 0) {
          new Notice(
            tr("notice.noSceneYet"),
          );
          return;
        }
        new SceneSuggestModal(this.app, this.collections.scenes, (scene) => {
          void this.launchScene(scene.id);
        }).open();
      },
    });
    for (const scene of this.collections.scenes)
      this.registerSceneCommand(scene);

    this.addCommand({
      id: "preload-audio",
      name: tr("command.preload"),
      callback: async () => {
        const files = this.getAllAudioFilesInLibrary();
        await this.engine.preload(files);
        new Notice(trn("notice.preloaded", files.length));
      },
    });

    this.addCommand({
      id: "clear-audio-cache",
      name: tr("command.clearCache"),
      callback: () => {
        this.engine.clearBufferCache();
        new Notice(tr("notice.cacheCleared"));
      },
    });

    this.addCommand({
      id: "reload-audio-list",
      name: tr("command.reload"),
      callback: () => {
        void this.reloadLibrary();
      },
    });

    this.addCommand({
      id: "quick-play-sound",
      name: tr("command.quickPlay"),
      callback: () => {
        const items = this.buildQuickPlayItems();
        if (!items.length) {
          new Notice(tr("notice.noAudioFiles"));
          return;
        }
        new QuickPlayModal(this.app, this, items).open();
      },
    });

    this.addCommand({
      id: "insert-note-playback-button",
      name: tr("command.insertButton"),
      callback: () => {
        this.openNoteButtonDesigner();
      },
    });

    this.addCommand({
      id: "edit-json-playlists",
      name: tr("command.editPlaylist"),
      callback: () => {
        this.openJsonPlaylistEditor();
      },
    });

    // Vault events
    const onVaultChange = (
      kind: VaultChangeKind,
      file: TAbstractFile,
      oldPath?: string,
    ) => {
      const relevant = shouldRescanForChange(
        { kind, path: file.path, oldPath, isFolder: file instanceof TFolder },
        this.getRescanFilterConfig(),
      );
      if (relevant) {
        this.requestRescan();
      } else if (kind === "modify" && file instanceof TFile) {
        // An audio file replaced in place keeps its path but changes size/duration.
        const ext = file.extension.toLowerCase();
        if (
          this.settings.extensions?.some(
            (e) => e.toLowerCase().replace(/^\./, "") === ext,
          )
        ) {
          this.refreshViews();
        }
      }
    };
    this.registerEvent(
      this.app.vault.on("create", (file) => onVaultChange("create", file)),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => onVaultChange("delete", file)),
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => onVaultChange("modify", file)),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        const isFolder = file instanceof TFolder;
        if (isFolder || file instanceof TFile) {
          this.migrateRenamedPath(oldPath, file.path, isFolder);
        }
        onVaultChange("rename", file, oldPath);
      }),
    );

    this.addSettingTab(new SoundboardSettingTab(this.app, this));

    // After layout restore, make sure all views are wired to the current library.
    this.app.workspace.onLayoutReady(() => {
      this.refreshViews();
    });

    // Transform special markdown syntax into note buttons.
    this.registerMarkdownPostProcessor((el) => {
      this.processNoteButtons(el);
    });

    // Flush deferred writes when the window is hidden or closed, since
    // onunload is not guaranteed to be awaited.
    this.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "hidden")
        void this.persistWriter.flushIfPending();
    });
    this.registerDomEvent(window, "pagehide", () => {
      void this.persistWriter.flushIfPending();
    });

    // Initial library build
    void this.rescan();
  }

  onunload() {
    void this.engine?.stopAll(0);
    this.engineNoteUnsub?.();
    this.engineDockUnsub?.();
    this.noteButtons.clear();
    this.unloaded = true;
    this.rescanScheduler.dispose();
    // Best effort: persist what is still pending, then refuse new deferred writes.
    void this.persistWriter.flushIfPending();
    this.persistWriter.dispose();
    this.playlistStates.clear();
    this.playIdToPlaylist.clear();
    this.engine?.shutdown();
  }

  // ===== CSS helper =====

  private getStyleDocuments(): Document[] {
    const docs = new Set<Document>();
    docs.add(window.activeDocument);

    this.app.workspace.iterateAllLeaves((leaf) => {
      const doc = leaf.view.containerEl.doc;
      if (doc) docs.add(doc);
    });

    return [...docs];
  }

  private getTileAspectRatioValue(preset: string): string {
    if (preset === "16:9") return "16 / 9";
    if (preset === "3:2") return "3 / 2";
    if (preset === "4:3") return "4 / 3";
    if (preset === "1:1") return "1 / 1";
    if (preset === "21:9") return "21 / 9";
    return "16 / 9";
  }

  applyCssVars() {
    const docs = this.getStyleDocuments();
    const h = Math.max(
      30,
      Math.min(400, Number(this.settings.tileHeightPx ?? 100)),
    );
    for (const doc of docs) {
      doc.documentElement.style.setProperty("--bsb-tile-height", `${h}px`);
    }

    const iconSize = Math.max(
      12,
      Math.min(200, Number(this.settings.noteIconSizePx ?? 40)),
    );
    for (const doc of docs) {
      doc.documentElement.style.setProperty(
        "--bsb-note-icon-size",
        `${iconSize}px`,
      );
    }

    const aspectRatio = this.getTileAspectRatioValue(
      this.settings.tileAspectRatioPreset,
    );
    const useAspectRatio = this.settings.tileSizingMode === "aspect-ratio";

    for (const doc of docs) {
      doc.documentElement.style.setProperty(
        "--bsb-tile-aspect-ratio",
        aspectRatio,
      );
      doc.documentElement.toggleClass(
        "bsb-use-tile-aspect-ratio",
        useAspectRatio,
      );
    }

    const setOrRemove = (name: string, value: string | undefined) => {
      const v = (value ?? "").trim();
      for (const doc of docs) {
        if (!v) doc.documentElement.style.removeProperty(name);
        else doc.documentElement.style.setProperty(name, v);
      }
    };

    const st = this.settings.style;
    setOrRemove("--bsb-card-bg-sounds", st.sounds.cardBg);
    setOrRemove("--bsb-card-border-sounds", st.sounds.cardBorder);
    setOrRemove("--bsb-tile-border-sounds", st.sounds.tileBorder);
    setOrRemove("--bsb-btn-bg-sounds", st.sounds.buttonBg);
    setOrRemove("--bsb-btn-border-sounds", st.sounds.buttonBorder);
    setOrRemove("--bsb-btn-color-sounds", st.sounds.buttonColor);

    setOrRemove("--bsb-card-bg-ambience", st.ambience.cardBg);
    setOrRemove("--bsb-card-border-ambience", st.ambience.cardBorder);
    setOrRemove("--bsb-tile-border-ambience", st.ambience.tileBorder);
    setOrRemove("--bsb-btn-bg-ambience", st.ambience.buttonBg);
    setOrRemove("--bsb-btn-border-ambience", st.ambience.buttonBorder);
    setOrRemove("--bsb-btn-color-ambience", st.ambience.buttonColor);

    setOrRemove("--bsb-card-bg-playlists", st.playlists.cardBg);
    setOrRemove("--bsb-card-border-playlists", st.playlists.cardBorder);
    setOrRemove("--bsb-tile-border-playlists", st.playlists.tileBorder);
    setOrRemove("--bsb-btn-bg-playlists", st.playlists.buttonBg);
    setOrRemove("--bsb-btn-border-playlists", st.playlists.buttonBorder);
    setOrRemove("--bsb-btn-color-playlists", st.playlists.buttonColor);
  }

  async prepareBeforeStartingSingle(
    file: LibraryFile,
    forceExclusive = false,
    skipExclusive = false,
  ): Promise<boolean> {
    const stopGeneration = this.playbackStopGeneration;

    if (skipExclusive) {
      // A scene already cut the other sounds once: its own sounds must not cut each other.
      await this.engine.stopByFile(file, 0);
    } else if (forceExclusive || this.settings.exclusivePlayback) {
      // The lock protects the playing sounds from every implicit cut.
      if (!this.lockActive)
        await this.engine.stopAll(this.settings.defaultFadeOutMs);
    } else if (!this.settings.allowOverlap) {
      await this.engine.stopByFile(file, 0);
    }

    return this.isPlaybackStartAllowed(stopGeneration);
  }

  /**
   * The other ambiences leave when an ambience starts: they fade out as the new one
   * fades in. Nothing leaves while the lock is on or when the setting is off.
   */
  replaceOtherAmbiences(startedPath: string): void {
    if (!this.settings.replaceAmbience || this.lockActive) return;
    // The sound was cut while it loaded (Stop all): nothing replaces the others.
    if (this.engine.getPathPlaybackState(startedPath) === "none") return;
    const running = this.engine
      .getPlayingFilePaths()
      .map((path) => ({ path, state: "playing" }));
    const leaving = ambiencesToReplace(running, startedPath, (path) =>
      this.getCategoryForPath(path),
    );
    for (const path of leaving) {
      const other = this.findLibraryFileByPath(path);
      if (!other) continue;
      this.engine
        .stopByFile(other, singleFadeOutMs(this.settings))
        .catch((err: unknown) => {
          console.error(
            "Better Soundboard: could not replace an ambience:",
            err,
          );
        });
    }
  }

  /** Sends the master volume to the engine, lowered while the duck is on. */
  applyMasterVolume(rampMs = 0): void {
    this.engine?.setMasterVolume(
      effectiveMasterVolume(
        this.settings.masterVolume,
        this.duckActive,
        this.settings.duckLevel,
      ),
      rampMs,
    );
  }

  isDuckActive(): boolean {
    return this.duckActive;
  }

  /** Switches the temporary volume duck. The saved master volume is never touched. */
  toggleDuck(): boolean {
    this.duckActive = !this.duckActive;
    this.applyMasterVolume(DUCK_RAMP_MS);
    this.refreshGlobalControls();
    return this.duckActive;
  }

  /** The lock of the sidebar buttons that cut or remove sounds. Not saved. */
  isLocked(): boolean {
    return this.lockActive;
  }

  toggleLock(): boolean {
    this.lockActive = !this.lockActive;
    this.refreshGlobalControls();
    return this.lockActive;
  }

  /**
   * Pauses or resumes every sound. The sidebar button (`fromButton`) uses the short
   * fades and a second click on Pause during the fade cuts the sound at once; the
   * external command keeps the default fades and does nothing special on a double call.
   */
  async togglePauseAll(fromButton = false): Promise<void> {
    if (!fromButton) {
      // External command: the plain toggle with the default fades, safe to call twice.
      const state = this.engine.getGlobalPlaybackState();
      if (state === "none") {
        new Notice(tr("notice.nothingPlaying"));
        return;
      }
      if (state === "paused")
        await this.engine.resumeAll(this.settings.defaultFadeInMs);
      else await this.engine.pauseAll(this.settings.defaultFadeOutMs);
      this.notifyControlsActionStateChanged();
      return;
    }

    const now = Date.now();
    const fadeMs = stopAllFadeOutMs(this.settings);
    const step = nextPauseStep(
      this.engine.getGlobalPlaybackState(),
      this.lastPauseClick,
      now,
      emergencyWindowMs(fadeMs),
    );

    if (step === "none") {
      new Notice(tr("notice.nothingPlaying"));
      return;
    }
    if (step === "ignore") return;

    this.lastPauseClick = {
      action: step === "resume-fade" ? "resume" : "pause",
      at: now,
    };

    if (step === "resume-fade") {
      await this.engine.resumeAll(fadeMs);
    } else {
      await this.engine.pauseAll(step === "pause-now" ? 0 : fadeMs);
    }
    this.notifyControlsActionStateChanged();
  }

  private refreshGlobalControls(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(
      VIEW_TYPE_BSB_SOUNDBOARD,
    )) {
      const view = leaf.view;
      if (view instanceof SidebarView) view.refreshGlobalControls();
    }
  }

  async stopAllPlayback(
    fadeOutMs = stopAllFadeOutMs(this.settings),
  ): Promise<void> {
    this.playbackStopGeneration++;

    for (const state of this.playlistStates.values()) {
      this.beginPlaylistRequest(state);
      state.handle = undefined;
      state.active = false;
      state.currentTrackPath = undefined;
    }

    this.playIdToPlaylist.clear();
    this.updateNoteButtonsPlayingState();
    this.notifyControlsActionStateChanged();

    await this.engine.stopAll(fadeOutMs);
  }

  private isPlaybackStartAllowed(stopGeneration: number): boolean {
    return stopGeneration === this.playbackStopGeneration;
  }

  // ===== View activation / library wiring =====

  /** Opens the setup page in a main tab, or shows the one that is already open. Desktop only. */
  activatePageView(): Promise<void> {
    if (!Platform.isDesktop) return Promise.resolve();
    // Two quick requests share one opening, so the page never opens twice.
    this.pageOpening ??= this.openPageView().finally(() => {
      this.pageOpening = null;
    });
    return this.pageOpening;
  }

  private pageOpening: Promise<void> | null = null;

  private async openPageView(): Promise<void> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null =
      workspace.getLeavesOfType(VIEW_TYPE_BSB_PAGE)[0] ?? null;
    try {
      if (!leaf) {
        leaf = workspace.getLeaf("tab");
        await leaf.setViewState({ type: VIEW_TYPE_BSB_PAGE, active: true });
      }
      await workspace.revealLeaf(leaf);
      const view = leaf.view;
      if (view instanceof PageView) view.focusActiveTab();
    } catch (error) {
      console.error("Better Soundboard: the setup page did not open", error);
      if (leaf && leaf.view.getViewType() !== VIEW_TYPE_BSB_PAGE) leaf.detach();
      new Notice(tr("notice.setupFailed"));
    }
  }

  async activateView() {
    await this.activateSoundboardView();
  }

  /**
   * Opens and reveals only the main soundboard view.
   */
  async activateSoundboardView() {
    const { workspace } = this.app;

    const sbLeaves = workspace.getLeavesOfType(VIEW_TYPE_BSB_SOUNDBOARD);
    let sbLeaf: WorkspaceLeaf | null = sbLeaves[0] ?? null;

    if (!sbLeaf) {
      sbLeaf = workspace.getRightLeaf(false);
      if (sbLeaf) {
        await sbLeaf.setViewState({
          type: VIEW_TYPE_BSB_SOUNDBOARD,
          active: true,
        });
      }
    }
    if (sbLeaf) {
      void workspace.revealLeaf(sbLeaf);
      await this.rebindLeafIfNeeded(sbLeaf);
    }
  }

  // ===== TTRPG Tools - Controls provider API =====

  private getControlsActions(): SoundboardControlsAction[] {
    const playbackState = this.engine?.getGlobalPlaybackState() ?? "none";
    const resumeAll = playbackState === "paused";
    const hasActivePlayback = playbackState !== "none";

    return [
      {
        id: "soundboard.open",
        name: tr("controls.openSoundboard"),
        icon: "music",
        group: tr("controls.views"),
        description: tr("controls.openSoundboardDesc"),
        available: true,
      },
      {
        id: "playback.pause-all",
        name: resumeAll ? tr("controls.resumeAll") : tr("controls.pauseAll"),
        icon: resumeAll ? "play" : "pause",
        group: tr("controls.playback"),
        description: resumeAll
          ? tr("controls.resumeAllDesc")
          : tr("controls.pauseAllDesc"),
        available: true,
        active: hasActivePlayback,
      },
      {
        id: "settings.open",
        name: tr("controls.openSettings"),
        icon: "settings",
        group: tr("controls.management"),
        description: tr("controls.openSettingsDesc"),
        available: true,
      },
    ];
  }

  private async executeControlsAction(actionId: string): Promise<void> {
    switch (actionId) {
      case "soundboard.open":
        await this.activateSoundboardView();
        return;

      case "playback.pause-all":
        await this.togglePauseAll();
        return;

      case "settings.open":
        this.openPluginSettings();
        return;

      default:
        throw new Error(tr("error.unknownControl", { actionId }));
    }
  }

  private notifyControlsActionStateChanged() {
    for (const callback of this.controlsActionListeners) {
      try {
        callback();
      } catch {
        // A faulty listener must not interfere with audio playback.
      }
    }
  }

  private openPluginSettings() {
    const appWithSettings = this.app as unknown as {
      setting?: {
        open: () => void;
        openTabById: (id: string) => void;
      };
    };

    appWithSettings.setting?.open();
    appWithSettings.setting?.openTabById(this.manifest.id);
  }

  async rescan() {
    const requestId = ++this.rescanRequestId;

    try {
      if (
        this.settings.soundLibraryLocation === "external" &&
        (!Platform.isDesktopApp ||
          !this.settings.externalSoundFolderPath.trim())
      ) {
        this.applyLibrary({
          topFolders: [],
          byFolder: {},
          allSingles: [],
        });
        this.libraryLoaded = true;
        this.refreshViews();
        if (Platform.isDesktopApp) this.shownRescanErrors.clear();
        if (!Platform.isDesktopApp) {
          this.noticeOnce(
            "mobile-external",
            tr("notice.externalDesktopOnly"),
          );
        }
        return;
      }

      const thumbFolder =
        this.settings.thumbnailFolderEnabled &&
        this.settings.thumbnailFolderPath.trim()
          ? this.settings.thumbnailFolderPath.trim()
          : undefined;

      const library = await buildLibrary(this.app, {
        location: this.settings.soundLibraryLocation,
        rootFolder:
          this.settings.soundLibraryLocation === "vault"
            ? this.settings.rootFolder
            : undefined,
        externalRootFolder:
          this.settings.soundLibraryLocation === "external"
            ? this.settings.externalSoundFolderPath
            : undefined,
        foldersLegacy: this.settings.rootFolder?.trim()
          ? undefined
          : this.settings.folders,
        exts: this.settings.extensions,
        includeRootFiles: this.settings.includeRootFiles,
        thumbnailFolder: thumbFolder,
      });

      if (requestId !== this.rescanRequestId || this.unloaded) return;

      this.applyLibrary(library);
      this.libraryLoaded = true;
      this.shownRescanErrors.clear();
      this.migrateLegacyAmbience();
      // After the migration: a restored ambience row must read its migrated loop and volume.
      this.dockController.restore();
      this.refreshViews();
    } catch (err) {
      if (requestId !== this.rescanRequestId) return;

      const error = unknownToError(err);
      console.error(
        "Better Soundboard: failed to reload audio library:",
        error,
      );

      this.refreshViews();
      this.noticeOnce(
        "load-error",
        tr("error.loadLibrary", { message: error.message }),
      );
    }
  }

  /** A new library: the dock reads its sounds from it. */
  private applyLibrary(library: LibraryModel): void {
    this.library = library;
    this.libraryFiles = indexLibrary(library);
    this.refreshPageViews();
  }

  /** The setup page redraws what the library, the collections and the tags feed. */
  private refreshPageViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_BSB_PAGE)) {
      const view = leaf.view;
      if (view instanceof PageView) view.refresh();
    }
  }

  /**
   * Once, when the library is known: the sounds under an "Ambience" folder get the
   * Ambience band, so they keep behaving as ambiences now that folders no longer decide.
   */
  private migrateLegacyAmbience(): void {
    if (this.settings.ambienceFoldersMigrated) return;
    if (!this.legacyFolderRule) {
      // A new install never had the folder rule: nothing to migrate.
      this.settings.ambienceFoldersMigrated = true;
      this.requestSave();
      return;
    }
    const files = this.getAllAudioFilesInLibrary();
    if (files.length === 0) return;

    const result = migrateAmbienceFolders({
      prefs: this.soundPrefs,
      paths: files.map((file) => file.path),
      keyOf: (path) => this.getPreferenceKey(path),
      volume: legacyAmbienceVolume(this.settings),
    });
    this.settings.ambienceFoldersMigrated = true;
    if (result.moved > 0) {
      this.soundPrefs = result.prefs;
      new Notice(
        tr("notice.ambienceMigrated", { count: result.moved }),
      );
    }
    this.requestSave();
  }

  /** Explicit user reload (button, command): always reports a failure again. */
  async reloadLibrary() {
    this.shownRescanErrors.clear();
    await this.rescan();
  }

  /** Shows a Notice once per key until a rescan succeeds or the user reloads explicitly. */
  private noticeOnce(key: string, message: string) {
    if (this.shownRescanErrors.has(key)) return;
    this.shownRescanErrors.add(key);
    new Notice(`Better Soundboard: ${message}`);
  }

  private getRescanFilterConfig(): RescanFilterConfig {
    const s = this.settings;
    const thumbs = s.thumbnailFolderEnabled
      ? s.thumbnailFolderPath?.trim()
      : "";
    return {
      location: s.soundLibraryLocation,
      rootFolder: s.rootFolder ?? "",
      legacyFolders: s.folders ?? [],
      extensions: s.extensions ?? [],
      thumbnailFolder: thumbs || undefined,
    };
  }

  private applyLocale(setting: unknown): void {
    // getLanguage() exists from Obsidian 1.8.7; before, moment follows the app.
    const language = requireApiVersion("1.8.7") ? getLanguage() : moment.locale();
    setLocale(setting === "en" || setting === "fr" ? setting : "system", language);
  }

  /** Saves the chosen language and draws the open views again. */
  async changeLanguage(locale: LocaleSetting): Promise<void> {
    this.settings.locale = locale;
    this.applyLocale(locale);
    await this.saveSettings();
    for (const type of [VIEW_TYPE_BSB_SOUNDBOARD, VIEW_TYPE_BSB_PAGE]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        const state = leaf.getViewState();
        // A view keeps its labels until it is built again.
        await leaf.setViewState({ type: "empty" });
        await leaf.setViewState(state);
      }
    }
    this.notifyControlsActionStateChanged();
  }

  refreshViews() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_BSB_SOUNDBOARD);
    for (const leaf of leaves) {
      void this.rebindLeafIfNeeded(leaf);
    }
  }

  private async rebindLeafIfNeeded(leaf: WorkspaceLeaf): Promise<void> {
    const view1 = leaf.view;
    if (hasSetLibrary(view1)) {
      view1.setLibrary(this.library);
      return;
    }
    try {
      await leaf.setViewState({
        type: VIEW_TYPE_BSB_SOUNDBOARD,
        active: true,
      });
      const view2 = leaf.view;
      if (hasSetLibrary(view2)) {
        view2.setLibrary(this.library);
      }
    } catch (err) {
      console.error("Better Soundboard: could not rebind view:", err);
    }
  }

  /** Debounced, coalesced rescan (vault events, text settings). */
  requestRescan() {
    this.rescanScheduler.request();
  }

  // ===== Per-sound / per-playlist prefs =====

  /**
   * Keeps per-sound and per-playlist preferences attached to a renamed file or
   * folder. Sound and playlist keys are "<location>:<path>" (vault renames only
   * concern the "vault" location); durations are keyed by the plain path.
   */
  private migrateRenamedPath(
    oldPath: string,
    newPath: string,
    isFolder: boolean,
  ) {
    const oldKey = `vault:${oldPath}`;
    const newKey = `vault:${newPath}`;

    const movedSounds = renameKeys(this.soundPrefs, oldKey, newKey, isFolder);
    const movedPlaylists = renameKeys(
      this.playlistPrefs,
      oldKey,
      newKey,
      isFolder,
    );
    const movedDurations =
      this.settings.soundLibraryLocation === "vault" &&
      renameKeys(this.durations, oldPath, newPath, isFolder);
    const movedViewModes = renameKeys(
      this.settings.folderViewModes ?? {},
      oldPath,
      newPath,
      isFolder,
    );
    let movedCollections = false;
    if (this.settings.soundLibraryLocation === "vault") {
      const moved = renameInCollections(
        this.collections,
        oldPath,
        newPath,
        isFolder,
      );
      movedCollections = moved.changed;
      this.collections = moved.collections;
      // A row of the dock follows the file; every open sidebar draws it again.
      this.dockController.renameDockPath(oldPath, newPath, isFolder);
    }
    if (
      movedSounds ||
      movedPlaylists ||
      movedDurations ||
      movedViewModes ||
      movedCollections
    ) {
      void this.saveSettings();
      this.refreshViews();
    }

    // The folder settings are not rewritten automatically: tell the user instead.
    if (isFolder && this.settings.soundLibraryLocation === "vault") {
      const s = this.settings;
      const affected =
        isSettingPathAffected(s.rootFolder ?? "", oldPath) ||
        (s.rootFolder?.trim()
          ? false
          : (s.folders ?? []).some((f) => isSettingPathAffected(f, oldPath))) ||
        (s.thumbnailFolderEnabled &&
          isSettingPathAffected(s.thumbnailFolderPath ?? "", oldPath));
      if (affected) {
        new Notice(
          tr("notice.folderRenamed", { folder: oldPath }),
        );
      }
    }
  }

  getPreferenceKey(path: string): string {
    const location = this.settings.soundLibraryLocation;
    return `${location}:${path}`;
  }

  getSoundPref(path: string): SoundPrefs {
    const key = this.getPreferenceKey(path);
    return (this.soundPrefs[key] ??= {});
  }

  setSoundPref(path: string, pref: SoundPrefs) {
    this.soundPrefs[this.getPreferenceKey(path)] = pref;
  }

  getPlaylistPref(folderPath: string): PlaylistPrefs {
    const key = this.getPreferenceKey(folderPath);
    return (this.playlistPrefs[key] ??= {});
  }

  // ===== Loop defaults (Ambience auto-loop) =====

  getDefaultLoopForPath(path: string): boolean {
    return this.getCategoryForPath(path) === "ambience";
  }

  getEffectiveLoopForPath(path: string): boolean {
    const pref = this.getSoundPref(path);
    if (typeof pref.loop === "boolean") return pref.loop;
    return this.getDefaultLoopForPath(path);
  }

  // ===== Persistence =====

  async loadAll() {
    const raw: unknown = await this.loadData();
    // Loading already writes texts (notices, names of unnamed scenes).
    this.applyLocale(
      (raw as { settings?: { locale?: unknown } } | null)?.settings?.locale,
    );
    const data = sanitizePersistedData<
      SoundboardSettings,
      SoundPrefs,
      PlaylistPrefs,
      DurationEntry
    >(raw, DEFAULT_SETTINGS);
    this.settings = data.settings;
    this.soundPrefs = data.soundPrefs;
    this.playlistPrefs = data.playlistPrefs;
    this.durations = data.durations;
    this.collections = data.collections;
    this.unknownDataKeys = data.unknownKeys;
    // A file of an older schema had folder-based ambiences: only then are the folders migrated.
    this.legacyFolderRule = needsBackup(raw) && schemaVersionOf(raw) < 2;

    // Write the cleaned-up file back once if anything had to be fixed or upgraded.
    // A file from an older schema is copied first (data.json.v<version>.bak): the upgrade drops fields for good.
    this.schemaVersion = data.schemaVersion;
    // Without its copy the old file must stay as it is: nothing is written until the next start.
    if (needsBackup(raw) && !(await this.backupDataFile(raw))) {
      this.writeBlocked = true;
      return;
    }
    if (raw && !deepEqual(raw, toPersistedObject(data))) this.requestSave();
  }

  /**
   * Copies the file as it was read to data.json.v<version>.bak, once; an existing copy is never replaced.
   * Returns false when no copy exists, so the caller keeps the old file untouched.
   */
  private async backupDataFile(raw: unknown): Promise<boolean> {
    try {
      const adapter = this.app.vault.adapter;
      const dir = this.manifest.dir;
      if (!dir) throw new Error("no plugin folder");
      const target = `${dir}/${backupFileName(raw)}`;
      if (await adapter.exists(target)) return true;
      await adapter.write(target, JSON.stringify(raw, null, 2));
      return true;
    } catch (err) {
      console.error("Better Soundboard: could not back up data.json:", err);
      new Notice(
        tr("notice.backupFailed"),
      );
      return false;
    }
  }

  /** Immediate, serialised write (explicit validations, structural settings). */
  async saveSettings() {
    await this.persistWriter.flush();
    this.applyCssVars();
  }

  /** Deferred write (~2 s) for high-frequency changes: sliders, measured durations. */
  requestSave() {
    this.persistWriter.schedule();
  }

  private async persistNow(): Promise<void> {
    if (this.writeBlocked) {
      this.lastWriteFailed = true;
      this.noticeOnce(
        "write-blocked",
        tr("notice.writeBlocked"),
      );
      return;
    }
    const data: PersistedData & Record<string, unknown> = {
      ...this.unknownDataKeys,
      schemaVersion: this.schemaVersion,
      settings: this.settings,
      soundPrefs: pruneEmptyEntries(this.soundPrefs),
      playlistPrefs: pruneEmptyEntries(this.playlistPrefs),
      durations: this.durations,
      collections: this.collections,
    };
    await this.saveData(data);
    this.lastWriteFailed = false;
  }

  private getAllAudioFilesInLibrary(): LibraryFile[] {
    const unique = new Map<string, LibraryFile>();
    for (const f of this.library.allSingles) unique.set(f.path, f);
    for (const top of this.library.topFolders) {
      const fc = this.library.byFolder[top];
      if (!fc) continue;
      for (const pl of fc.playlists) {
        for (const t of pl.tracks) unique.set(t.path, t);
      }
    }
    return [...unique.values()];
  }

  findLibraryFileByPath(path: string): LibraryFile | null {
    return (
      this.getAllAudioFilesInLibrary().find((file) => file.path === path) ??
      null
    );
  }

  /**
   * Public read-only list used by the JSON playlist editor.
   */
  getAllAudioFiles(): LibraryFile[] {
    return this.getAllAudioFilesInLibrary();
  }
  // ===== Rename a sound from the page =====

  /** Why the sound cannot be renamed from the page, or null when it can. */
  getRenameBlocker(path: string): string | null {
    if (this.settings.soundLibraryLocation !== "vault") {
      return tr("rename.vaultOnly");
    }
    return this.app.vault.getAbstractFileByPath(path) instanceof TFile
      ? null
      : tr("rename.notInVault");
  }

  /** What the name rules need to know about the file and its folder; null when it cannot be renamed. */
  getRenameContext(path: string): NameContext | null {
    if (this.getRenameBlocker(path) !== null) return null;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return null;
    const parent = file.parent;
    return {
      currentName: file.name,
      folderPath: parent && parent.path !== "/" ? parent.path : "",
      siblingNames: (parent?.children ?? []).map((child) => child.name),
      audioExtensions: this.settings.extensions ?? [],
    };
  }

  /**
   * Renames through Obsidian. The vault then fires its rename event, which
   * moves the preferences, the collections and the dock (migrateRenamedPath).
   * The engine and the dock are only read.
   */
  renameSoundFile(
    path: string,
    newPath: string,
    isolated: PlaybackState,
  ): Promise<RenameOutcome> {
    return renameSound(
      {
        isBusy: (target) =>
          isSoundBusy(
            target,
            this.engine,
            this.dockController.entries,
            isolated,
          ),
        renameFile: async (from, to) => {
          const file = this.app.vault.getAbstractFileByPath(from);
          if (!(file instanceof TFile)) {
            throw new Error(tr("rename.fileGone"));
          }
          await this.app.fileManager.renameFile(file, to);
        },
        playlistsCiting: (target) => this.playlistsCitingPath(target),
        persist: async () => {
          await this.saveSettings();
          return !this.lastWriteFailed;
        },
        movedAnyway: (from, to) =>
          this.app.vault.getAbstractFileByPath(from) === null &&
          this.app.vault.getAbstractFileByPath(to) instanceof TFile,
      },
      path,
      newPath,
    );
  }

  /** Names of the JSON playlists whose tracks include the sound. */
  private playlistsCitingPath(path: string): string[] {
    const names: string[] = [];
    for (const content of Object.values(this.library.byFolder)) {
      for (const playlist of content.playlists) {
        if (
          playlist.kind === "json" &&
          playlist.tracks.some((track) => track.path === path)
        ) {
          names.push(playlist.name);
        }
      }
    }
    return names;
  }

  private noteAccess(): NoteAccess {
    const vault = this.app.vault;
    const noteAt = (path: string): TFile => {
      const file = vault.getAbstractFileByPath(path);
      if (!(file instanceof TFile)) throw new Error(tr("rename.noteGone"));
      return file;
    };
    return {
      notePaths: () => vault.getMarkdownFiles().map((file) => file.path),
      read: (path) => vault.cachedRead(noteAt(path)),
      process: async (path, change) => {
        await vault.process(noteAt(path), change);
      },
    };
  }

  /** Notes of the vault that hold a button of the sound. */
  findNotesLinkingSound(
    path: string,
  ): Promise<{ hits: NoteHit[]; unreadable: number }> {
    return findNotesLinking(this.noteAccess(), path);
  }

  /** Points the buttons of the confirmed notes to the new path, one note at a time. */
  updateSoundNoteLinks(
    hits: readonly NoteHit[],
    oldPath: string,
    newPath: string,
  ): Promise<{ updated: number; failed: string[] }> {
    return updateNotes(this.noteAccess(), hits, oldPath, newPath);
  }

  /**
   * JSON playlists store paths relative to the configured library root.
   * External libraries already use relative paths, while vault files need
   * their configured root-folder prefix removed.
   */
  getJsonPlaylistTrackPath(file: LibraryFile): string {
    if (isExternalAudioFile(file)) {
      return file.path;
    }

    const root = this.library.rootFolder;
    if (!root) {
      throw new Error(
        tr("playlist.needsRoot"),
      );
    }

    if (!file.path.startsWith(`${root}/`)) {
      throw new Error(
        tr("playlist.outsideRoot", { path: file.path }),
      );
    }

    return file.path.slice(root.length + 1);
  }

  resolveJsonPlaylistTrackPath(path: string): LibraryFile | null {
    const normalized = path.trim().replace(/\\/g, "/").replace(/^\/+/, "");
    if (!normalized) return null;

    const directMatch = this.findLibraryFileByPath(normalized);
    if (directMatch) return directMatch;

    const root = this.library.rootFolder;
    if (!root) return null;

    return this.findLibraryFileByPath(`${root}/${normalized}`);
  }

  openJsonPlaylistEditor(existingPlaylistPath?: string) {
    new JsonPlaylistEditorModal(this.app, this, existingPlaylistPath).open();
  }

  async loadJsonPlaylistDocument(
    playlistPath: string,
  ): Promise<JsonPlaylistDocument> {
    const playlist = this.findPlaylistByPath(playlistPath);

    if (!playlist || playlist.kind !== "json" || !playlist.definitionFile) {
      throw new Error(tr("playlist.jsonNotFound", { path: playlistPath }));
    }

    const source = playlist.definitionFile;
    const text = isExternalAudioFile(source)
      ? await readExternalFileText(source.absolutePath)
      : await this.app.vault.cachedRead(source);

    return parseJsonPlaylistDocument(text, playlist.path);
  }

  async saveJsonPlaylist(options: SaveJsonPlaylistOptions): Promise<string> {
    const parentFolder = options.parentFolder.trim();
    const name = options.name.trim();

    if (!parentFolder) {
      throw new Error(tr("playlist.chooseCategory"));
    }

    if (!name) {
      throw new Error(tr("playlist.enterName"));
    }

    if (!options.tracks.length) {
      throw new Error(tr("playlist.addTrack"));
    }

    const validParent = this.library.topFolders.includes(parentFolder);
    if (!validParent) {
      throw new Error(tr("playlist.categoryGone"));
    }

    const document = createJsonPlaylistDocument(
      name,
      options.tracks,
      options.coverPath,
    );
    const serialized = stringifyJsonPlaylistDocument(document);
    const fileName = toJsonPlaylistFileName(name);

    const existing = options.existingPlaylistPath
      ? this.findPlaylistByPath(options.existingPlaylistPath)
      : null;

    if (existing && existing.kind !== "json") {
      throw new Error(tr("playlist.jsonOnly"));
    }

    if (this.settings.soundLibraryLocation === "external") {
      const root = resolveExternalPath(this.settings.externalSoundFolderPath);
      const targetAbsolutePath = resolveExternalChildPath(
        root,
        parentFolder,
        fileName,
      );

      const oldAbsolutePath =
        existing?.definitionFile && isExternalAudioFile(existing.definitionFile)
          ? existing.definitionFile.absolutePath
          : undefined;

      if (
        targetAbsolutePath !== oldAbsolutePath &&
        externalPathExists(targetAbsolutePath)
      ) {
        throw new Error(
          tr("playlist.fileExists", { fileName }),
        );
      }

      await writeExternalFileText(targetAbsolutePath, serialized);

      if (oldAbsolutePath && oldAbsolutePath !== targetAbsolutePath) {
        await deleteExternalFile(oldAbsolutePath);
      }

      await this.rescan();
      return `${parentFolder}/${fileName}`;
    }

    const targetPath = `${parentFolder}/${fileName}`;
    const oldPath =
      existing?.definitionFile && !isExternalAudioFile(existing.definitionFile)
        ? existing.definitionFile.path
        : undefined;
    const targetFile = this.app.vault.getAbstractFileByPath(targetPath);

    if (targetPath !== oldPath && targetFile instanceof TFile) {
      throw new Error(
        tr("playlist.fileExists", { fileName }),
      );
    }

    if (targetPath === oldPath && targetFile instanceof TFile) {
      await this.app.vault.modify(targetFile, serialized);
    } else {
      await this.app.vault.create(targetPath, serialized);
    }

    if (oldPath && oldPath !== targetPath) {
      const oldFile = this.app.vault.getAbstractFileByPath(oldPath);
      if (oldFile instanceof TFile) {
        await this.app.fileManager.trashFile(oldFile);
      }
    }

    await this.rescan();
    return targetPath;
  }

  async deleteJsonPlaylist(playlistPath: string): Promise<void> {
    const playlist = this.findPlaylistByPath(playlistPath);

    if (!playlist || playlist.kind !== "json" || !playlist.definitionFile) {
      throw new Error(tr("playlist.jsonNotFound", { path: playlistPath }));
    }

    if (isExternalAudioFile(playlist.definitionFile)) {
      await deleteExternalFile(playlist.definitionFile.absolutePath);
    } else {
      await this.app.fileManager.trashFile(playlist.definitionFile);
    }

    await this.rescan();
  }

  // ===== Ambience + volume helpers =====

  /** Sort tags created in the settings. */
  getSoundTags(): readonly SoundTag[] {
    return this.settings.soundTags;
  }

  /** Volume of each default band. */
  getBandVolumes(): Readonly<BandVolumes> {
    return this.settings.bandVolumes;
  }

  /** Bands added by the user. */
  getUserBands(): readonly UserBand[] {
    return this.settings.userBands;
  }

  /** Ids of the sort tags of a sound, in the order the user gave them. */
  getTagIdsForPath(path: string): readonly string[] {
    return this.soundPrefs[this.getPreferenceKey(path)]?.tags ?? [];
  }

  /** The default band and the overwrite of a sound. */
  getBandsForPath(path: string): { band?: TagType; overwrite?: string } {
    const pref = this.soundPrefs[this.getPreferenceKey(path)];
    return { band: pref?.band, overwrite: pref?.overwrite };
  }

  /** The band that counts for a sound: the overwrite when it exists, else the default band. */
  getActiveBandForPath(path: string) {
    return activeBand(
      this.soundPrefs[this.getPreferenceKey(path)],
      this.settings.bandVolumes,
      this.settings.userBands,
    );
  }

  /** The type of the band decides the behaviour; no band means an effect. */
  getCategoryForPath(path: string): TagType {
    return categoryOf(
      this.soundPrefs[this.getPreferenceKey(path)],
      this.settings.bandVolumes,
      this.settings.userBands,
    );
  }

  /** Fade in of a single sound: ambiences fade in, the others start at once. */
  getFadeInMsForPath(path: string): number {
    return startFadeInMs(
      this.getCategoryForPath(path) === "ambience",
      this.settings,
    );
  }

  /** Volume sent to the engine: the volume of the sound times the volume of its band. */
  getEffectiveVolumeForPath(path: string, rawVolume?: number): number {
    const pref = this.soundPrefs[this.getPreferenceKey(path)];
    return effectiveVolume(
      rawVolume ?? pref?.volume ?? 1,
      pref,
      this.settings.bandVolumes,
      this.settings.userBands,
    );
  }

  /**
   * Apply a volume (0..1) of the sound to every playing instance of the path;
   * the volume of its band is applied on top.
   */
  applyEffectiveVolumeForSingle(path: string, rawVolume: number) {
    this.engine.setVolumeForPath(
      path,
      this.getEffectiveVolumeForPath(path, rawVolume),
    );
  }

  /** Replaces the sort tag definitions and drops the removed tags from every sound. */
  setSoundTags(tags: SoundTag[]): void {
    this.settings.soundTags = tags;
    this.soundPrefs = keepKnownTags(this.soundPrefs, tags);
    this.refreshTagViews();
    this.requestSave();
  }

  /** Sets the sort tags of one sound; an empty list removes the field. */
  setTagIdsForPath(path: string, ids: readonly string[]): void {
    const pref = this.getSoundPref(path);
    if (ids.length > 0) pref.tags = [...ids];
    else delete pref.tags;
    this.setSoundPref(path, pref);
    this.refreshTagViews();
    this.requestSave();
  }

  /**
   * Sets the default band and the overwrite of one sound. An effect default is stored as no field,
   * an unknown overwrite is dropped. The volume of the new band applies to the playing sound.
   */
  setBandsForPath(
    path: string,
    band: TagType | undefined,
    overwrite: string | undefined,
  ): void {
    const pref = this.getSoundPref(path);
    if (band && band !== "effect") pref.band = band;
    else delete pref.band;
    if (
      overwrite &&
      this.settings.userBands.some((candidate) => candidate.id === overwrite)
    ) {
      pref.overwrite = overwrite;
    } else {
      delete pref.overwrite;
    }
    this.setSoundPref(path, pref);
    this.reapplyBandVolumes([path]);
    this.refreshTagViews();
    this.requestSave();
  }

  /** Replaces the bands added by the user; the sounds that pointed to a removed band fall back on their default band. */
  setUserBands(bands: UserBand[]): void {
    const affected = this.playingPathsWhere((path) => {
      const overwrite = this.soundPrefs[this.getPreferenceKey(path)]?.overwrite;
      return overwrite !== undefined;
    });
    this.settings.userBands = bands;
    this.soundPrefs = pruneEmptyEntries(keepKnownBands(this.soundPrefs, bands));
    this.reapplyBandVolumes(affected);
    this.refreshTagViews();
    this.requestSave();
  }

  /** Called by the sliders of the Mix band: the id of a default band is its type. */
  setBandVolumeFromSlider(bandId: string, volume: number): void {
    const next = setBandVolume(
      this.settings.bandVolumes,
      this.settings.userBands,
      bandId,
      volume,
    );
    this.settings.bandVolumes = next.volumes;
    this.settings.userBands = next.bands;
    this.reapplyBandVolumes(
      pathsInBand(
        this.engine?.getPlayingFilePaths() ?? [],
        (path) => this.bandsOfSound(path),
        this.settings.bandVolumes,
        this.settings.userBands,
        bandId,
      ),
    );
    this.requestSave();
    this.refreshPageVolumes();
  }

  /** The setup page puts its volume sliders in line, without drawing a list again. */
  private refreshPageVolumes(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_BSB_PAGE)) {
      const view = leaf.view;
      if (view instanceof PageView) view.refreshVolumes();
    }
  }

  /** The track a playlist is playing now: it follows the volume of its playlist, never a band. */
  private isPlaylistTrack(path: string): boolean {
    for (const state of this.playlistStates.values()) {
      if (state.currentTrackPath === path) return true;
    }
    return false;
  }

  /** The band fields of a sound; null for a playlist track, which no band slider moves. */
  private bandsOfSound(path: string): SoundPrefs | undefined | null {
    if (this.isPlaylistTrack(path)) return null;
    return this.soundPrefs[this.getPreferenceKey(path)];
  }

  /** Playing sounds that satisfy the test; the track of a playlist never matches. */
  private playingPathsWhere(test: (path: string) => boolean): string[] {
    return (this.engine?.getPlayingFilePaths() ?? []).filter(
      (path) => !this.isPlaylistTrack(path) && test(path),
    );
  }

  /** Sends the volume again to the given sounds only, so other volumes and fades are left alone. */
  private reapplyBandVolumes(paths: readonly string[]): void {
    const playing = new Set(this.engine?.getPlayingFilePaths() ?? []);
    for (const path of paths) {
      if (playing.has(path))
        this.engine.setVolumeForPath(
          path,
          this.getEffectiveVolumeForPath(path),
        );
    }
  }

  /** Redraws the Mix band, the tiles and the dock of every sidebar. */
  refreshTagViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(
      VIEW_TYPE_BSB_SOUNDBOARD,
    )) {
      const view = leaf.view;
      if (view instanceof SidebarView) view.refreshTags();
    }
    this.refreshPageViews();
  }

  // ===== Favourites, recents, scenes and the dock kept between sessions =====

  getCollections(): Readonly<Collections> {
    return this.collections;
  }

  toggleFavoritePath(path: string): void {
    this.collections.favorites = toggleFavorite(
      this.collections.favorites,
      path,
    );
    this.collectionsChanged();
  }

  /** The sidebar calls this when the user starts a sound from the list. */
  recordRecent(path: string, refresh = true): void {
    this.collections.recents = pushRecent(this.collections.recents, path);
    this.collectionsChanged(refresh);
  }

  /** Saves sounds as a scene and gives it a command. Undefined when there is no sound. */
  saveScene(name: string, paths: readonly string[]): Scene | undefined {
    const before = this.collections.scenes;
    const scenes = addScene(before, name, paths);
    if (scenes.length === before.length) return undefined;
    this.collections.scenes = scenes;
    const scene = scenes[scenes.length - 1];
    if (scene) this.registerSceneCommand(scene);
    this.collectionsChanged();
    return scene;
  }

  renameSceneById(id: string, name: string): void {
    this.collections.scenes = renameScene(this.collections.scenes, id, name);
    this.collectionsChanged();
  }

  removeSceneById(id: string): void {
    this.collections.scenes = removeScene(this.collections.scenes, id);
    this.collectionsChanged();
  }

  // ===== Scenes edited from the page =====

  /** True once the library lists sounds: without it a lost file cannot be told from an unloaded folder. */
  isSceneLibraryReady(): boolean {
    return this.libraryFiles.size > 0;
  }

  /** True when the sidebar can start this sound, which is what a scene needs. */
  sceneSoundExists(path: string): boolean {
    return this.libraryFiles.has(path);
  }

  /** The sounds a scene can hold: the ones the sidebar can start. */
  getSceneSounds(): LibraryFile[] {
    return [...this.libraryFiles.values()];
  }

  /** Why a change to the scenes, tags or bands would not be kept, or null when it would. */
  getWriteBlocker(): string | null {
    return this.writeBlocked
      ? tr("notice.writeBlockedShort")
      : null;
  }

  getSceneWriteBlocker(): string | null {
    return this.getWriteBlocker();
  }

  /** How many sounds carry a sort tag. Read only, for the confirmation before a deletion. */
  getTagUsage(tagId: string): number {
    return tagUsageCount(this.soundPrefs, tagId);
  }

  /** How many sounds play with a band of the user instead of their default band. */
  getBandUsage(bandId: string): number {
    return bandUsageCount(this.soundPrefs, bandId);
  }

  /**
   * Gives a scene another list of sounds, in the order they start. The scene
   * keeps its id, so its command and its place in the sidebar stay. Returns
   * false, and changes nothing, for an unknown scene, an empty list or a
   * write that would be lost.
   */
  updateScenePaths(id: string, paths: readonly string[]): boolean {
    if (this.getSceneWriteBlocker() !== null) return false;
    const next = applyScenePaths(this.collections.scenes, id, paths);
    if (next === null) return false;
    if (next === this.collections.scenes) return true;
    this.collections.scenes = [...next];
    this.collectionsChanged();
    return true;
  }

  /** A new scene made of one sound: the data holds no scene without a sound. */
  createSceneWith(name: string, firstPath: string): Scene | undefined {
    if (this.getSceneWriteBlocker() !== null) return undefined;
    if (!this.libraryFiles.has(firstPath)) return undefined;
    const named =
      name.trim() === "" ? freeSceneName(this.collections.scenes) : name;
    return this.saveScene(named, [firstPath]);
  }

  /** The sidebar keeps the rows of its dock here; nothing redraws. */
  setDockPaths(paths: readonly string[]): void {
    const same =
      paths.length === this.collections.dockPaths.length &&
      paths.every((path, i) => path === this.collections.dockPaths[i]);
    if (same) return;
    this.collections.dockPaths = [...paths];
    this.requestSave();
  }

  async launchScene(id: string): Promise<void> {
    const scene = sceneOf(this.collections.scenes, id);
    if (!scene) {
      new Notice(tr("notice.sceneGone"));
      return;
    }
    await this.activateSoundboardView();
    await this.dockController.launchScene(scene, (promise) => {
      promise.catch((err: unknown) => {
        console.error("Better Soundboard: scene action failed:", err);
      });
    });
  }

  /**
   * One command per scene, so a key can be bound to it. Obsidian cannot remove
   * a command: a removed scene answers with a notice, a renamed one shows its
   * new name after the next start.
   */
  private registerSceneCommand(scene: Scene): void {
    const id = `launch-scene-${scene.id}`;
    if (this.sceneCommandIds.has(id)) return;
    this.sceneCommandIds.add(id);
    this.addCommand({
      id,
      name: tr("command.launchNamedScene", { name: scene.name }),
      callback: () => {
        void this.launchScene(scene.id);
      },
    });
  }

  private collectionsChanged(refresh = true): void {
    this.requestSave();
    if (!refresh) return;
    for (const leaf of this.app.workspace.getLeavesOfType(
      VIEW_TYPE_BSB_SOUNDBOARD,
    )) {
      const view = leaf.view;
      if (view instanceof SidebarView) view.refreshCollections();
    }
    this.refreshPageViews();
  }
  // ===== Simple view (grid vs list) =====

  // ===== Volume sliders =====
  // Each view owns the registry of its own sliders (see SliderRegistry).

  /**
   * Called from UI sliders when the user changes a volume.
   * - updates the saved per-sound preference
   * - applies the effective volume to all currently playing instances
   * - synchronises all sliders for this path in all open views
   */
  setVolumeForPathFromSlider(
    path: string,
    rawVolume: number,
    source?: HTMLInputElement,
  ) {
    const v = Math.max(0, Math.min(1, rawVolume));
    const pref = this.getSoundPref(path);
    pref.volume = v;
    this.setSoundPref(path, pref);

    this.applyEffectiveVolumeForSingle(path, v);
    this.syncVolumeSlidersForPath(path, v, source);

    this.requestSave();
  }

  /** Mirrors a volume change on the sliders owned by each open view. */
  private syncVolumeSlidersForPath(
    path: string,
    volume: number,
    source?: HTMLInputElement,
  ) {
    this.dockController.setVolume(path, volume);
    for (const leaf of this.app.workspace.getLeavesOfType(
      VIEW_TYPE_BSB_SOUNDBOARD,
    )) {
      const view = leaf.view;
      if (view instanceof SidebarView) {
        view.syncVolumeSlider(path, volume, source);
      }
    }
  }

  // ===== Duration metadata (simple view) =====

  /**
   * Request a formatted duration string for a file, using a persistent cache
   * and a small queue of HTMLAudio metadata loaders.
   */
  requestDurationFormatted(file: LibraryFile, cb: (text: string) => void) {
    const seconds = this.getCachedDurationSeconds(file);
    if (seconds != null) {
      cb(this.formatDuration(seconds));
      return;
    }

    const path = file.path;
    let job = this.pendingDuration.get(path);
    const wrapped = (secs: number) => {
      cb(this.formatDuration(secs));
    };

    if (!job) {
      job = {
        file,
        callbacks: new Set<(seconds: number) => void>(),
        loading: false,
      };
      this.pendingDuration.set(path, job);
    }
    job.callbacks.add(wrapped);

    this.startNextDurationJobs();
  }

  private getCachedDurationSeconds(file: LibraryFile): number | null {
    const entry = this.durations[file.path];
    if (!entry) return null;
    const stat = file.stat;
    if (!stat) return null;
    if (entry.mtime === stat.mtime && entry.size === stat.size) {
      return entry.seconds;
    }
    return null;
  }

  private startNextDurationJobs() {
    if (this.currentDurationLoads >= this.maxConcurrentDurationLoads) {
      return;
    }

    const entries = Array.from(this.pendingDuration.entries());
    for (const [path, job] of entries) {
      if (this.currentDurationLoads >= this.maxConcurrentDurationLoads) {
        break;
      }
      if (job.loading) continue;

      job.loading = true;
      this.currentDurationLoads++;

      void this.loadDurationWithHtmlAudio(job.file)
        .then((seconds) => {
          const stat = job.file.stat;
          if (stat) {
            this.durations[path] = {
              seconds,
              mtime: stat.mtime,
              size: stat.size,
            };
          }

          for (const cb of job.callbacks) {
            try {
              cb(seconds);
            } catch {
              // Ignore callback errors.
            }
          }
          job.callbacks.clear();
          this.requestSave();
        })
        .catch(() => {
          for (const cb of job.callbacks) {
            try {
              cb(0);
            } catch {
              // Ignore callback errors.
            }
          }
          job.callbacks.clear();
        })
        .finally(() => {
          this.pendingDuration.delete(path);
          this.currentDurationLoads--;
          this.startNextDurationJobs();
        });
    }
  }

  private async loadDurationWithHtmlAudio(file: LibraryFile): Promise<number> {
    return new Promise<number>((resolve, reject) => {
      try {
        const audio = new Audio();
        audio.preload = "metadata";
        audio.src = getLibraryFileResourcePath(this.app, file);

        const cleanup = () => {
          audio.onloadedmetadata = null;
          audio.onerror = null;
          audio.src = "";
        };

        audio.onloadedmetadata = () => {
          const secs = Number.isFinite(audio.duration) ? audio.duration : 0;
          cleanup();
          resolve(secs);
        };

        audio.onerror = () => {
          cleanup();
          reject(new Error(tr("error.metadata")));
        };
      } catch (err) {
        reject(unknownToError(err));
      }
    });
  }

  private formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return "";
    const total = Math.round(seconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  // ===== Quick-play modal helpers =====

  buildQuickPlayItems(): QuickPlayItem[] {
    const files = this.getAllAudioFilesInLibrary().slice();
    files.sort((a, b) => a.path.localeCompare(b.path));

    const byName = new Map<string, QuickPlayItem>();

    for (const file of files) {
      const name = file.basename;
      if (byName.has(name)) continue;

      const context = this.buildContextForFile(file);
      byName.set(name, {
        file,
        label: name,
        context,
      });
    }

    const items = Array.from(byName.values());
    items.sort((a, b) => {
      const byLabel = a.label.localeCompare(b.label);
      if (byLabel !== 0) return byLabel;
      return a.context.localeCompare(b.context);
    });
    return items;
  }

  private buildContextForFile(file: LibraryFile): string {
    const path = file.path;
    const root = this.library.rootFolder;
    let rel = path;

    if (root && (path === root || path.startsWith(root + "/"))) {
      rel = path.slice(root.length + 1);
    }

    const lastSlash = rel.lastIndexOf("/");
    const folderPart = lastSlash >= 0 ? rel.slice(0, lastSlash) : "";
    return folderPart || tr("label.rootFolder");
  }

  async playFromQuickPicker(file: LibraryFile) {
    const path = file.path;

    // With the sidebar open, the sound follows the same rules and gets its row in the dock.
    if (
      this.app.workspace.getLeavesOfType(VIEW_TYPE_BSB_SOUNDBOARD).length > 0
    ) {
      // The dock does not index every sound (root files, JSON playlist tracks): then fall through.
      if (await this.dockController.playPath(path)) return;
    }

    // A music or an ambience does not start twice; an effect can overlap itself.
    if (
      this.getCategoryForPath(path) !== "effect" &&
      this.engine.getPathInstanceCount(path) > 0
    ) {
      new Notice(tr("notice.alreadyPlaying", { name: file.basename }));
      return;
    }

    const effective = this.getEffectiveVolumeForPath(path);
    const fadeInMs = this.getFadeInMsForPath(path);

    if (!(await this.prepareBeforeStartingSingle(file))) {
      return;
    }

    await this.engine.play(file, {
      volume: effective,
      loop: this.getEffectiveLoopForPath(path),
      fadeInMs,
    });
    this.replaceOtherAmbiences(path);
    this.recordRecent(path);
  }

  // ===== Playlist runtime control (for UI + playlist note buttons) =====

  isPlaylistActive(playlistPath: string): boolean {
    const st = this.playlistStates.get(playlistPath);
    return !!st?.active;
  }

  async startPlaylist(
    pl: PlaylistInfo,
    selectionIndices?: number[],
    forceExclusive = false,
  ): Promise<void> {
    const trackCount = pl.tracks.length;
    if (trackCount === 0) return;

    const st = this.ensurePlaylistState(pl);
    const requestToken = this.beginPlaylistRequest(st);
    const stopGeneration = this.playbackStopGeneration;

    const indices = this.normalizeSelectionIndices(
      selectionIndices,
      trackCount,
    );
    if (!indices.length) return;

    const pref = this.getPlaylistPref(pl.path);
    const fadeOutMs = pref.fadeOutMs ?? this.settings.defaultFadeOutMs;

    st.indices = pref.randomSingleTrackLoop
      ? indices
      : pref.shuffle
        ? this.shuffleArray(indices)
        : indices;
    st.position = pref.randomSingleTrackLoop
      ? this.getRandomPlaylistPosition(st)
      : 0;

    if (st.handle) {
      try {
        await st.handle.stop({ fadeOutMs });
      } catch {
        // Ignore errors when stopping an already-stopped handle.
      }
    }

    if (
      !this.isPlaylistRequestCurrent(st, requestToken) ||
      !this.isPlaybackStartAllowed(stopGeneration)
    ) {
      return;
    }

    // The lock protects the playing sounds from every implicit cut.
    if (forceExclusive && !this.lockActive) {
      await this.engine.stopAll(fadeOutMs);
    }

    if (
      !this.isPlaylistRequestCurrent(st, requestToken) ||
      !this.isPlaybackStartAllowed(stopGeneration)
    ) {
      return;
    }

    await this.playPlaylistIndex(
      pl,
      st,
      st.position,
      requestToken,
      stopGeneration,
    );
  }

  private ensurePlaylistState(pl: PlaylistInfo): PlaylistRuntimeState {
    let st = this.playlistStates.get(pl.path);
    if (!st) {
      st = {
        path: pl.path,
        indices: [],
        position: 0,
        requestToken: 0,
        active: false,
      };
      this.playlistStates.set(pl.path, st);
    }

    // Sanitize indices after library reloads.
    const trackCount = pl.tracks.length;
    if (st.indices.length) {
      const maxIndex = trackCount - 1;
      st.indices = st.indices.filter((i) => i >= 0 && i <= maxIndex);
      if (!st.indices.length) {
        st.indices = this.buildFullTrackIndexList(trackCount);
        st.position = 0;
      } else if (st.position >= st.indices.length) {
        st.position = 0;
      }
    }

    return st;
  }

  private buildFullTrackIndexList(count: number): number[] {
    if (count <= 0) return [];
    const arr: number[] = [];
    for (let i = 0; i < count; i++) arr.push(i);
    return arr;
  }

  private normalizeSelectionIndices(
    selection: number[] | undefined,
    trackCount: number,
  ): number[] {
    if (trackCount <= 0) return [];

    if (!selection || !selection.length) {
      return this.buildFullTrackIndexList(trackCount);
    }

    const maxIndex = trackCount - 1;
    const seen = new Set<number>();
    const out: number[] = [];

    for (const idx of selection) {
      if (idx < 0 || idx > maxIndex) continue;
      if (seen.has(idx)) continue;
      seen.add(idx);
      out.push(idx);
    }

    if (!out.length) {
      return this.buildFullTrackIndexList(trackCount);
    }
    return out;
  }

  private shuffleArray<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private getRandomPlaylistPosition(
    st: PlaylistRuntimeState,
    avoidPosition?: number,
  ): number {
    if (st.indices.length <= 1) return 0;

    const positions = st.indices.map((_trackIndex, position) => position);
    const candidates =
      avoidPosition != null
        ? positions.filter((position) => position !== avoidPosition)
        : positions;

    const pool = candidates.length > 0 ? candidates : positions;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private async playPlaylistIndex(
    pl: PlaylistInfo,
    st: PlaylistRuntimeState,
    position: number,
    requestToken: number,
    stopGeneration: number,
  ): Promise<void> {
    if (
      !this.isPlaylistRequestCurrent(st, requestToken) ||
      !this.isPlaybackStartAllowed(stopGeneration)
    ) {
      return;
    }

    const trackCount = pl.tracks.length;
    if (!trackCount) {
      st.active = false;
      st.handle = undefined;
      st.currentTrackPath = undefined;
      return;
    }

    if (!st.indices.length) {
      st.indices = this.buildFullTrackIndexList(trackCount);
      st.position = 0;
    }

    if (position < 0 || position >= st.indices.length) {
      position = 0;
    }

    const trackIdx = st.indices[position];
    if (trackIdx < 0 || trackIdx >= trackCount) {
      st.indices = this.buildFullTrackIndexList(trackCount);
      st.position = 0;
      if (!st.indices.length) {
        st.active = false;
        st.handle = undefined;
        st.currentTrackPath = undefined;
        return;
      }
      await this.playPlaylistIndex(pl, st, 0, requestToken, stopGeneration);
      return;
    }

    const file = pl.tracks[trackIdx];
    const pref = this.getPlaylistPref(pl.path);
    const effectiveVol = pref.volume ?? 1;
    const fadeInMs = pref.fadeInMs ?? this.settings.defaultFadeInMs;
    const loopSingleTrack = !!pref.randomSingleTrackLoop;

    if (this.settings.exclusivePlayback && !this.lockActive) {
      await this.engine.stopAll(
        pref.fadeOutMs ?? this.settings.defaultFadeOutMs,
      );
    }

    if (
      !this.isPlaylistRequestCurrent(st, requestToken) ||
      !this.isPlaybackStartAllowed(stopGeneration)
    ) {
      return;
    }

    st.position = position;
    st.active = true;
    st.currentTrackPath = file.path;

    try {
      const handle = await this.engine.play(file, {
        volume: effectiveVol,
        loop: loopSingleTrack,
        fadeInMs,
      });

      if (
        !this.isPlaylistRequestCurrent(st, requestToken) ||
        !this.isPlaybackStartAllowed(stopGeneration)
      ) {
        await handle?.stop({ fadeOutMs: 0 });
        return;
      }

      if (!handle) {
        st.active = false;
        st.handle = undefined;
        st.currentTrackPath = undefined;
        return;
      }

      st.handle = handle;
      this.playIdToPlaylist.set(handle.id, pl.path);
    } catch (err) {
      if (
        !this.isPlaylistRequestCurrent(st, requestToken) ||
        !this.isPlaybackStartAllowed(stopGeneration)
      ) {
        return;
      }

      console.error(
        "Better Soundboard: failed to play playlist track",
        pl.path,
        err,
      );
      st.active = false;
      st.handle = undefined;
      st.currentTrackPath = undefined;
    }
  }

  private async onPlaylistTrackEndedNaturally(
    playlistPath: string,
  ): Promise<void> {
    const pl = this.findPlaylistByPath(playlistPath);
    if (!pl) return;

    const st = this.playlistStates.get(playlistPath);
    if (!st || !st.active) return;
    const requestToken = this.beginPlaylistRequest(st);
    const stopGeneration = this.playbackStopGeneration;

    const trackCount = pl.tracks.length;
    if (!trackCount) {
      st.active = false;
      st.handle = undefined;
      st.currentTrackPath = undefined;
      return;
    }

    if (!st.indices.length) {
      st.indices = this.buildFullTrackIndexList(trackCount);
      st.position = 0;
    }

    const pref = this.getPlaylistPref(playlistPath);

    if (pref.randomSingleTrackLoop) {
      const nextPos = this.getRandomPlaylistPosition(st, st.position);
      await this.playPlaylistIndex(
        pl,
        st,
        nextPos,
        requestToken,
        stopGeneration,
      );
      return;
    }

    const lastPos = st.indices.length - 1;
    const atLast = st.position >= lastPos;

    if (atLast) {
      if (pref.loop) {
        if (pref.shuffle) {
          st.indices = this.shuffleArray(st.indices);
        }
        await this.playPlaylistIndex(pl, st, 0, requestToken, stopGeneration);
      } else {
        st.handle = undefined;
        st.active = false;
        st.currentTrackPath = undefined;
      }
    } else {
      await this.playPlaylistIndex(
        pl,
        st,
        st.position + 1,
        requestToken,
        stopGeneration,
      );
    }
  }

  private beginPlaylistRequest(st: PlaylistRuntimeState): number {
    st.requestToken++;
    return st.requestToken;
  }

  private isPlaylistRequestCurrent(
    st: PlaylistRuntimeState,
    requestToken: number,
  ): boolean {
    return st.requestToken === requestToken;
  }

  findPlaylistByPath(playlistPath: string): PlaylistInfo | null {
    if (!this.library) return null;
    for (const f of this.library.topFolders) {
      const c = this.library.byFolder[f];
      if (!c) continue;
      const pl = c.playlists.find((p) => p.path === playlistPath);
      if (pl) return pl;
    }
    return null;
  }

  private parsePlaylistRangeSpec(
    rangeSpec: string | undefined,
    trackCount: number,
  ): number[] {
    if (trackCount <= 0) return [];
    if (!rangeSpec || !rangeSpec.trim()) {
      return this.buildFullTrackIndexList(trackCount);
    }

    const indices: number[] = [];
    const seen = new Set<number>();
    const parts = rangeSpec
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    if (!parts.length) return [];

    for (const part of parts) {
      const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);

      if (rangeMatch) {
        const start1 = parseInt(rangeMatch[1], 10);
        const end1 = parseInt(rangeMatch[2], 10);

        if (Number.isNaN(start1) || Number.isNaN(end1)) return [];

        const start = Math.min(start1, end1);
        const end = Math.max(start1, end1);

        for (let i = start; i <= end; i++) {
          const zero = i - 1;
          if (zero >= 0 && zero < trackCount && !seen.has(zero)) {
            seen.add(zero);
            indices.push(zero);
          }
        }
        continue;
      }

      const singleMatch = part.match(/^(\d+)$/);
      if (!singleMatch) return [];

      const number = parseInt(singleMatch[1], 10);
      const zero = number - 1;

      if (Number.isNaN(number) || zero < 0 || zero >= trackCount) {
        return [];
      }

      if (!seen.has(zero)) {
        seen.add(zero);
        indices.push(zero);
      }
    }

    return indices;
  }

  private async handlePlaylistButtonClick(
    playlistPath: string,
    rangeSpec?: string,
    forceExclusive = false,
  ) {
    const pl = this.findPlaylistByPath(playlistPath);
    if (!pl) {
      new Notice(tr("notice.playlistNotFound", { path: playlistPath }));
      return;
    }

    const indices = this.parsePlaylistRangeSpec(rangeSpec, pl.tracks.length);
    if (!indices.length) {
      new Notice(tr("notice.rangeNoTracks"));
      return;
    }

    await this.startPlaylist(pl, indices, forceExclusive);
  }

  // ===== Note-button designer =====

  openNoteButtonDesigner() {
    const markdownView =
      this.lastMarkdownView ??
      this.app.workspace.getActiveViewOfType(MarkdownView);

    if (!markdownView?.editor) {
      new Notice(
        tr("notice.openNoteToInsert"),
      );
      return;
    }

    const editor = markdownView.editor;

    new NoteButtonDesignerModal(this.app, this, (markdown) => {
      editor.replaceSelection(markdown);
    }).open();
  }

  private parseNoteButtonPresentation(
    title: string | null | undefined,
  ): NoteButtonPresentation {
    const raw = title?.trim() ?? "";
    if (!raw) return {};

    const separator = " | ";
    const separatorIndex = raw.lastIndexOf(separator);

    if (separatorIndex < 0) {
      return { imagePath: raw };
    }

    const imagePath = raw.slice(0, separatorIndex).trim();
    const rawSize = raw
      .slice(separatorIndex + separator.length)
      .trim()
      .replace(/px$/i, "");
    const imageSizePx = Number(rawSize);

    if (
      !imagePath ||
      !Number.isFinite(imageSizePx) ||
      imageSizePx < 8 ||
      imageSizePx > 512
    ) {
      // Treat malformed new syntax as the old image-path-only syntax.
      return { imagePath: raw };
    }

    return {
      imagePath,
      imageSizePx,
    };
  }

  private applyNoteButtonPresentation(
    button: HTMLButtonElement,
    label: string,
    title: string | null | undefined,
  ) {
    const presentation = this.parseNoteButtonPresentation(title);

    if (presentation.imagePath) {
      const imageFile = this.app.vault.getAbstractFileByPath(
        presentation.imagePath,
      );

      if (imageFile instanceof TFile) {
        const image = button.createEl("img");
        image.src = this.app.vault.getResourcePath(imageFile);
        image.alt = label;
        button.title = label;
        button.classList.add("bsb-note-thumb");

        if (presentation.imageSizePx != null) {
          button.style.setProperty(
            "--bsb-note-icon-size",
            `${presentation.imageSizePx}px`,
          );
        }

        return;
      }
    }

    button.textContent = label;
  }

  // ===== Note buttons inside markdown =====

  /**
   * Transform markdown patterns like:
   *   [Rain](bsb-sound:Folder/Sub/MyFile.ogg)
   *   [Battle Theme](bsb-exclusive-sound:Folder/Sub/BattleTheme.ogg)
   *   [Rain](bsb-sound:Folder/Sub/MyFile.ogg "thumbs/rain.png")
   *   [BossFight](bsb-playlist:Soundbar/Dungeon/BossFight#1-4)
   *   [BossFight](bsb-exclusive-playlist:Soundbar/Dungeon/BossFight#1-4)
   * into clickable buttons that trigger playback.
   */
  private processNoteButtons(root: HTMLElement) {
    const doc = root.doc ?? window.activeDocument;
    const anchors = root.querySelectorAll<HTMLAnchorElement>(
      'a[href^="bsb-sound:"], a[href^="bsb-exclusive-sound:"], a[href^="bsb-playlist:"], a[href^="bsb-exclusive-playlist:"]',
    );

    for (const a of Array.from(anchors)) {
      const hrefAttr =
        a.getAttribute("data-href") ?? a.getAttribute("href") ?? "";
      if (!hrefAttr) continue;

      const label = a.textContent || "";

      const isExclusiveSound = hrefAttr.startsWith("bsb-exclusive-sound:");

      if (hrefAttr.startsWith("bsb-sound:") || isExclusiveSound) {
        const prefix = isExclusiveSound ? "bsb-exclusive-sound:" : "bsb-sound:";
        const raw = hrefAttr.slice(prefix.length);
        const path = raw.replace(/^\/+/, "");

        const button = a.createEl("button");
        button.classList.add("bsb-stop");
        button.dataset.path = path;
        if (isExclusiveSound) {
          button.dataset.exclusive = "true";
        }

        this.applyNoteButtonPresentation(
          button,
          label,
          a.getAttribute("title"),
        );

        button.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          void this.handleNoteButtonClick(path, isExclusiveSound);
        };

        this.noteButtons.add(button);
        a.replaceWith(button);
      } else {
        const isExclusivePlaylist = hrefAttr.startsWith(
          "bsb-exclusive-playlist:",
        );
        const prefix = isExclusivePlaylist
          ? "bsb-exclusive-playlist:"
          : "bsb-playlist:";

        if (!hrefAttr.startsWith(prefix)) continue;

        const raw = hrefAttr.slice(prefix.length);
        const [rawPlaylistPath, rangeSpec] = raw.split("#", 2);
        const playlistPath = rawPlaylistPath.replace(/^\/+/, "");

        const button = a.createEl("button");
        button.classList.add("bsb-stop");
        button.dataset.playlistPath = playlistPath;
        if (isExclusivePlaylist) {
          button.dataset.exclusive = "true";
        }
        if (rangeSpec) {
          button.dataset.playlistRange = rangeSpec.trim();
        }

        this.applyNoteButtonPresentation(
          button,
          label || playlistPath,
          a.getAttribute("title"),
        );

        button.onclick = (ev: MouseEvent) => {
          ev.preventDefault();
          ev.stopPropagation();
          void this.handlePlaylistButtonClick(
            playlistPath,
            rangeSpec,
            isExclusivePlaylist,
          );
        };

        this.noteButtons.add(button);
        a.replaceWith(button);
      }
    }

    const pattern =
      /\[([^\]]+)\]\((bsb-sound|bsb-exclusive-sound|bsb-playlist|bsb-exclusive-playlist):([^")]+)(?:\s+"([^"]+)")?\)/g;

    const nodeFilter = doc.defaultView?.NodeFilter ?? NodeFilter;
    const walker = doc.createTreeWalker(root, nodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (
        node.nodeType === Node.TEXT_NODE &&
        node.nodeValue &&
        node.nodeValue.includes("bsb-")
      ) {
        const parent = node.parentElement;
        if (parent && (parent.tagName === "CODE" || parent.tagName === "PRE")) {
          continue;
        }
        textNodes.push(node as Text);
      }
    }

    for (const textNode of textNodes) {
      const parent = textNode.parentElement;
      if (!parent) continue;

      const original = textNode.nodeValue ?? "";
      let lastIndex = 0;

      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;

      while ((match = pattern.exec(original)) !== null) {
        const [full, label, kind, rawPath, thumbPathRaw] = match;

        const before = original.slice(lastIndex, match.index);
        if (before) {
          parent.insertBefore(doc.createTextNode(before), textNode);
        }

        if (kind === "bsb-sound" || kind === "bsb-exclusive-sound") {
          const path = rawPath.replace(/^\/+/, "");
          const isExclusiveSound = kind === "bsb-exclusive-sound";

          const button = parent.createEl("button");
          parent.insertBefore(button, textNode);

          button.classList.add("bsb-stop");
          button.dataset.path = path;

          if (isExclusiveSound) {
            button.dataset.exclusive = "true";
          }

          this.applyNoteButtonPresentation(button, label, thumbPathRaw);

          button.onclick = (ev: MouseEvent) => {
            ev.preventDefault();
            ev.stopPropagation();
            void this.handleNoteButtonClick(path, isExclusiveSound);
          };

          this.noteButtons.add(button);
        } else {
          const isExclusivePlaylist = kind === "bsb-exclusive-playlist";
          const [rawPlaylistPath, rangeSpec] = rawPath.split("#", 2);
          const playlistPath = rawPlaylistPath.replace(/^\/+/, "");

          const button = parent.createEl("button");
          parent.insertBefore(button, textNode);

          button.classList.add("bsb-stop");
          button.dataset.playlistPath = playlistPath;

          if (isExclusivePlaylist) {
            button.dataset.exclusive = "true";
          }

          if (rangeSpec) {
            button.dataset.playlistRange = rangeSpec.trim();
          }

          this.applyNoteButtonPresentation(
            button,
            label || playlistPath,
            thumbPathRaw,
          );

          button.onclick = (ev: MouseEvent) => {
            ev.preventDefault();
            ev.stopPropagation();

            void this.handlePlaylistButtonClick(
              playlistPath,
              rangeSpec,
              isExclusivePlaylist,
            );
          };

          this.noteButtons.add(button);
        }

        lastIndex = match.index + full.length;
      }

      if (lastIndex === 0) {
        continue;
      }

      const after = original.slice(lastIndex);
      if (after) {
        parent.insertBefore(doc.createTextNode(after), textNode);
      }

      textNode.remove();
    }

    if (this.noteButtons.size > 0) {
      this.updateNoteButtonsPlayingState();
    }
  }

  private async handleNoteButtonClick(path: string, forceExclusive = false) {
    const file = this.findLibraryFileByPath(path);
    if (!file) {
      new Notice(tr("notice.fileNotFound", { path }));
      return;
    }

    const effective = this.getEffectiveVolumeForPath(path);

    const playing = new Set(this.engine.getPlayingFilePaths());

    if (playing.has(path)) {
      await this.engine.stopByFile(file, singleFadeOutMs(this.settings));
    } else {
      if (!(await this.prepareBeforeStartingSingle(file, forceExclusive))) {
        return;
      }

      await this.engine.play(file, {
        volume: effective,
        loop: this.getEffectiveLoopForPath(path),
        fadeInMs: this.getFadeInMsForPath(path),
      });
      this.replaceOtherAmbiences(path);
    }

    this.updateNoteButtonsPlayingState();
  }

  private updateNoteButtonsPlayingState() {
    if (!this.engine) return;
    const playingPaths = new Set(this.engine.getPlayingFilePaths());

    for (const btn of Array.from(this.noteButtons)) {
      if (!btn.isConnected) {
        this.noteButtons.delete(btn);
        continue;
      }

      const filePath = btn.dataset.path;
      const playlistPath = btn.dataset.playlistPath;

      let active = false;

      if (filePath) {
        active = playingPaths.has(filePath);
      } else if (playlistPath) {
        active = this.isPlaylistActive(playlistPath);
      }

      btn.classList.toggle("playing", active);
    }
  }

  // ===== Insert buttons into active note (from settings modals) =====

  insertSoundButtonIntoActiveNote(filePath: string, exclusive = false) {
    const mdView =
      this.lastMarkdownView ??
      this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!mdView) {
      new Notice(tr("notice.noEditorInsert"));
      return;
    }

    const editor = mdView.editor;
    if (!editor) {
      new Notice(tr("notice.noEditorView"));
      return;
    }

    const file = this.findLibraryFileByPath(filePath);
    const label = file?.basename ?? filePath.split("/").pop() ?? filePath;

    const scheme = exclusive ? "bsb-exclusive-sound" : "bsb-sound";
    const text = `[${label}](${scheme}:${filePath})`;
    editor.replaceSelection(text);
  }

  insertPlaylistButtonIntoActiveNote(playlistPath: string, exclusive = false) {
    const mdView =
      this.lastMarkdownView ??
      this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!mdView) {
      new Notice(tr("notice.noEditorInsert"));
      return;
    }

    const editor = mdView.editor;
    if (!editor) {
      new Notice(tr("notice.noEditorView"));
      return;
    }

    const pl = this.findPlaylistByPath(playlistPath);
    if (!pl) {
      new Notice(tr("notice.playlistNotFound", { path: playlistPath }));
      return;
    }

    const count = pl.tracks.length;
    if (!count) {
      new Notice(tr("notice.playlistEmpty"));
      return;
    }

    const label = pl.name;
    const spec = count === 1 ? "1" : `1-${count}`;
    const scheme = exclusive ? "bsb-exclusive-playlist" : "bsb-playlist";
    const text = `[${label}](${scheme}:${playlistPath}#${spec})`;
    editor.replaceSelection(text);
  }
}
