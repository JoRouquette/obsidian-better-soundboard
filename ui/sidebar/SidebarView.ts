import { ItemView, Notice, WorkspaceLeaf } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { LibraryModel } from "../../util/fileDiscovery";
import type { LibraryFile } from "../../util/externalFiles";
import {
  addEntry,
  applyEvent,
  applyEventWithInstances,
  clearEntries,
  closeEntry,
  hasEntry,
  setLoop,
  setVolume,
  toggleAction,
  type DockEntry,
} from "../../util/dockState";
import { buildTree, filterTree, type SortOrder, type TreeFile } from "../../util/libraryTree";
import { parseExpanded, pruneExpanded, setFolderOpen } from "../../util/folderExpansion";
import { folderPaths } from "../../util/libraryTree";
import { singleFadeOutMs } from "../../util/fades";
import { TopBar } from "./TopBar";
import { globalPauseAction, isBlockedByLock, type PauseAction } from "../../util/globalControls";
import { FolderList } from "./FolderList";
import { Dock } from "./Dock";
import { TagsModal } from "./TagsModal";
import { ambiencesToReplace } from "../../util/soundTags";

export const VIEW_TYPE_BSB_SOUNDBOARD = "bsb-soundboard-view";

interface SidebarState extends Record<string, unknown> {
  expanded?: string[];
  order?: SortOrder;
  mixOpen?: boolean;
}

/** The sidebar: top controls, folder list and dock. */
export default class SidebarView extends ItemView {
  private expanded: string[] = [];
  private order: SortOrder = "asc";
  private mixOpen = false;
  private query = "";
  private dock: DockEntry[] = [];
  private shownPause?: PauseAction;
  private shownDuck?: boolean;
  private shownLock?: boolean;
  private library?: LibraryModel;
  private filesByPath = new Map<string, LibraryFile>();
  private readonly starting = new Set<string>();

  private topBar?: TopBar;
  private folderList?: FolderList;
  private dockView?: Dock;
  private unsubEngine?: () => void;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_BSB_SOUNDBOARD;
  }

  getDisplayText(): string {
    return "Soundboard";
  }

  getIcon(): string {
    return "music";
  }

  getState(): SidebarState {
    return { expanded: [...this.expanded], order: this.order, mixOpen: this.mixOpen };
  }

  async setState(state: unknown): Promise<void> {
    const raw: Record<string, unknown> =
      state && typeof state === "object" ? (state as Record<string, unknown>) : {};
    this.expanded = parseExpanded(raw.expanded);
    this.order = raw.order === "desc" ? "desc" : "asc";
    this.mixOpen = raw.mixOpen === true;
    this.topBar?.setOrder(this.order);
    this.renderList();
    await Promise.resolve();
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("bsb-sb");
    if (!this.library) this.library = this.plugin.library;
    this.indexFiles();

    this.build();

    // Sounds already playing when the view opens (the view was closed and reopened).
    for (const path of this.plugin.engine.getPlayingFilePaths()) {
      const file = this.filesByPath.get(path);
      if (file && !hasEntry(this.dock, path)) {
        this.dock = addEntry(this.dock, {
          path,
          name: file.basename,
          loop: this.plugin.getEffectiveLoopForPath(path),
          volume: this.plugin.getSoundPref(path).volume ?? 1,
        });
        this.dock = applyEventWithInstances(
          this.dock,
          { type: "start", filePath: path },
          this.plugin.engine.getPathInstanceCount(path),
          this.plugin.engine.getPathPlaybackState(path) === "paused",
        );
      }
    }
    this.renderDock();

    this.unsubEngine = this.plugin.engine.on((event) => {
      this.refreshGlobalControls();
      if (!hasEntry(this.dock, event.filePath)) return;
      // An effect can overlap itself: the row follows the playbacks that are left.
      this.dock = applyEventWithInstances(
        this.dock,
        event,
        this.plugin.engine.getPathInstanceCount(event.filePath),
        this.plugin.engine.getPathPlaybackState(event.filePath) === "paused",
      );
      this.renderDock();
    });
    await Promise.resolve();
  }

  async onClose(): Promise<void> {
    this.unsubEngine?.();
    this.unsubEngine = undefined;
    this.dockView?.clear();
    this.contentEl.removeClass("bsb-sb");
    await Promise.resolve();
  }

  /** Called by the plugin when the library changes. */
  setLibrary(library: LibraryModel): void {
    this.library = library;
    this.indexFiles();
    if (library.topFolders.length > 0) {
      const pruned = pruneExpanded(this.expanded, this.allFolderPaths());
      if (pruned.length !== this.expanded.length) {
        this.expanded = pruned;
        this.app.workspace.requestSaveLayout();
      }
    }
    this.renderList();
  }

  /** Called by the plugin to mirror a volume change made on another slider. */
  syncVolumeSlider(path: string, volume: number, source?: HTMLInputElement): void {
    this.dock = setVolume(this.dock, path, volume);
    this.dockView?.setVolume(path, volume, source);
  }

  /** Called by the plugin when the tags or the tags of a sound change. */
  refreshTags(): void {
    this.topBar?.setMix(this.plugin.getSoundTags());
    this.renderList();
    this.renderDock();
  }

  /** Brings the pause and duck buttons in line with the engine. */
  refreshGlobalControls(): void {
    if (!this.topBar) return;

    const pause = globalPauseAction(this.plugin.engine.getGlobalPlaybackState());
    if (pause !== this.shownPause) {
      this.shownPause = pause;
      this.topBar.setPauseAction(pause);
    }

    const duck = this.plugin.isDuckActive();
    if (duck !== this.shownDuck) {
      this.shownDuck = duck;
      this.topBar.setDuck(duck);
    }

    const locked = this.plugin.isLocked();
    if (locked !== this.shownLock) {
      this.shownLock = locked;
      this.topBar.setLocked(locked);
      this.dockView?.setLocked(locked);
      this.renderDock();
    }
  }

  // ===== Build and render =====

  private build(): void {
    const { contentEl } = this;
    contentEl.empty();

    const pause = globalPauseAction(this.plugin.engine.getGlobalPlaybackState());
    const duck = this.plugin.isDuckActive();
    const locked = this.plugin.isLocked();
    this.shownPause = pause;
    this.shownDuck = duck;
    this.shownLock = locked;

    this.topBar = new TopBar(
      contentEl,
      {
        onStopAll: () => {
          if (isBlockedByLock("stop-all", this.plugin.isLocked())) return;
          this.run(this.plugin.stopAllPlayback());
        },
        onTogglePause: () => this.run(this.plugin.togglePauseAll()),
        onToggleDuck: () => {
          this.plugin.toggleDuck();
        },
        onToggleLock: () => {
          this.plugin.toggleLock();
        },
        onMasterChange: (volume) => {
          this.plugin.settings.masterVolume = volume;
          this.plugin.applyMasterVolume();
          this.plugin.requestSave();
        },
        onQueryChange: (query) => {
          this.query = query;
          this.renderList();
        },
        onMixVolume: (tagId, volume) => this.plugin.setTagVolumeFromSlider(tagId, volume),
        onMixToggle: (open) => {
          if (open === this.mixOpen) return;
          this.mixOpen = open;
          this.app.workspace.requestSaveLayout();
        },
        onToggleSort: () => {
          this.order = this.order === "asc" ? "desc" : "asc";
          this.topBar?.setOrder(this.order);
          this.renderList();
          this.app.workspace.requestSaveLayout();
        },
      },
      {
        master: this.plugin.settings.masterVolume,
        pause,
        duck,
        locked,
        query: this.query,
        order: this.order,
        mixOpen: this.mixOpen,
        tags: this.plugin.getSoundTags(),
      },
    );

    const listEl = contentEl.createDiv({ cls: "bsb-sb-list" });
    this.folderList = new FolderList(listEl, {
      onToggle: (path, open) => {
        this.expanded = setFolderOpen(this.expanded, path, open);
        this.app.workspace.requestSaveLayout();
      },
      onPick: (file) => this.run(this.pick(file)),
      onMenu: (file) => {
        const name = this.filesByPath.get(file.path)?.basename ?? file.name;
        new TagsModal(this.app, this.plugin, file.path, name).open();
      },
    });

    const dockEl = contentEl.createDiv({ cls: "bsb-sb-dock" });
    this.dockView = new Dock(dockEl, {
      onToggle: (path) => this.run(this.toggle(path)),
      onLoop: (path) => this.toggleLoop(path),
      onVolume: (path, volume, source) => {
        this.dock = setVolume(this.dock, path, volume);
        this.plugin.setVolumeForPathFromSlider(path, volume, source);
      },
      onClose: (path) => {
        if (isBlockedByLock("close", this.plugin.isLocked())) return;
        this.run(this.close(path));
      },
      onClear: () => {
        if (isBlockedByLock("clear", this.plugin.isLocked())) return;
        this.run(this.clearDock());
      },
    });
    this.dockView.setLocked(this.plugin.isLocked());

    this.renderList();
    this.renderDock();
  }

  private renderList(): void {
    if (!this.folderList || !this.library) return;
    const tree = filterTree(buildTree(this.library, this.order), this.query);
    const searching = this.query.trim() !== "";
    this.folderList.render(tree, {
      expanded: this.expanded,
      forceOpen: searching,
      isDocked: (path) => this.isGreyedOut(path),
      emptyText: searching ? "No matching sound or folder." : "No sound found.",
    });
  }

  private renderDock(): void {
    this.dockView?.render(this.dock);
    this.folderList?.refreshDocked((path) => this.isGreyedOut(path));
  }

  /** A music or an ambience already in the dock cannot start twice; an effect always can. */
  private isGreyedOut(path: string): boolean {
    return hasEntry(this.dock, path) && this.plugin.getCategoryForPath(path) !== "effect";
  }

  // ===== Actions =====

  /** Runs a handler promise so that an engine error never goes unhandled. */
  private run(promise: Promise<unknown>): void {
    promise.catch((err: unknown) => {
      console.error("Better Soundboard: sidebar action failed:", err);
    });
  }

  private fadeOutMs(): number {
    return singleFadeOutMs(this.plugin.settings);
  }

  private fadeInMs(path: string): number {
    return this.plugin.getFadeInMsForPath(path);
  }

  /**
   * Marks an entry as stopped when its sound did not start. An effect that
   * still plays from an earlier click keeps its row.
   */
  private markNotStarted(path: string): void {
    if (this.plugin.engine.getPathInstanceCount(path) > 0) return;
    this.dock = applyEvent(this.dock, { type: "stop", filePath: path, reason: "stopped" });
    this.renderDock();
  }

  /** The other ambiences leave when an ambience starts: they fade out as the new one fades in. */
  private replaceOtherAmbiences(startedPath: string): void {
    const plugin = this.plugin;
    if (!plugin.settings.replaceAmbience) return;
    const running = plugin.engine
      .getPlayingFilePaths()
      .map((path) => ({ path, state: "playing" }));
    const leaving = ambiencesToReplace(running, startedPath, (path) =>
      plugin.getCategoryForPath(path),
    );
    for (const path of leaving) {
      const other = this.filesByPath.get(path);
      if (other) this.run(plugin.engine.stopByFile(other, this.fadeOutMs()));
    }
  }

  /**
   * Starts a sound with its saved settings. Returns false when nothing plays:
   * stop all pressed meanwhile, or the engine failed.
   */
  private async startFile(file: LibraryFile): Promise<boolean> {
    const plugin = this.plugin;
    // An effect can start again while it plays: only the others wait for their loading.
    const guarded = plugin.getCategoryForPath(file.path) !== "effect";
    if (guarded) {
      if (this.starting.has(file.path)) return false;
      this.starting.add(file.path);
    }
    try {
      if (!(await plugin.prepareBeforeStartingSingle(file))) return false;
      await plugin.engine.play(file, {
        volume: plugin.getEffectiveVolumeForPath(file.path),
        loop: this.dock.find((e) => e.path === file.path)?.loop ?? plugin.getEffectiveLoopForPath(file.path),
        fadeInMs: this.fadeInMs(file.path),
      });
      // Stop all pressed while the sound was loading: the engine drops it without an event.
      if (plugin.engine.getPathPlaybackState(file.path) === "none") return false;
      // The other ambiences leave only once this one really plays.
      this.replaceOtherAmbiences(file.path);
      // The loop button may have been pressed while the sound was still loading.
      const row = this.dock.find((e) => e.path === file.path);
      if (row) plugin.engine.setLoopByFile(file, row.loop);
      return true;
    } catch (err) {
      console.error("Better Soundboard: could not play", file.path, err);
      new Notice(`Could not play ${file.basename}.`);
      return false;
    } finally {
      if (guarded) this.starting.delete(file.path);
    }
  }

  private async pick(treeFile: TreeFile): Promise<void> {
    const file = this.filesByPath.get(treeFile.path);
    if (!file) return;
    if (this.isGreyedOut(file.path)) return;
    const pref = this.plugin.getSoundPref(file.path);
    this.dock = addEntry(this.dock, {
      path: file.path,
      name: file.basename,
      loop: this.plugin.getEffectiveLoopForPath(file.path),
      volume: pref.volume ?? 1,
    });
    this.renderDock();
    const started = await this.startFile(file);
    if (!started) this.markNotStarted(file.path);
  }

  private async toggle(path: string): Promise<void> {
    const file = this.filesByPath.get(path);
    const entry = this.dock.find((e) => e.path === path);
    if (!file || !entry) return;
    const action = toggleAction(entry);
    if (action === "pause") {
      await this.plugin.engine.pauseByFile(file, this.fadeOutMs());
    } else if (action === "resume") {
      await this.plugin.engine.resumeByFile(file, this.fadeInMs(path));
    } else {
      const started = await this.startFile(file);
      if (!started && !this.starting.has(path)) this.markNotStarted(path);
    }
  }

  private toggleLoop(path: string): void {
    const entry = this.dock.find((e) => e.path === path);
    if (!entry) return;
    const loop = !entry.loop;
    this.dock = setLoop(this.dock, path, loop);
    // The choice belongs to the dock row: the saved preference of the sound is left alone.
    const file = this.filesByPath.get(path);
    if (file) this.plugin.engine.setLoopByFile(file, loop);
    this.renderDock();
  }

  private async close(path: string): Promise<void> {
    const file = this.filesByPath.get(path);
    this.dock = closeEntry(this.dock, path);
    this.renderDock();
    if (file) await this.plugin.engine.stopByFile(file, this.fadeOutMs());
  }

  /** Empties the dock and stops what it held. Stop all alone never empties it. */
  private async clearDock(): Promise<void> {
    const paths = this.dock.map((entry) => entry.path);
    this.dock = clearEntries();
    this.renderDock();
    await Promise.allSettled(
      paths.map((path) => {
        const file = this.filesByPath.get(path);
        return file ? this.plugin.engine.stopByFile(file, this.fadeOutMs()) : Promise.resolve();
      }),
    );
  }

  // ===== Library =====

  private indexFiles(): void {
    this.filesByPath = new Map();
    const library = this.library;
    if (!library) return;
    for (const folder of library.topFolders) {
      const content = library.byFolder[folder];
      if (!content) continue;
      for (const file of content.files) this.filesByPath.set(file.path, file);
      for (const playlist of content.playlists) {
        if (playlist.kind !== "folder") continue;
        for (const file of playlist.tracks) this.filesByPath.set(file.path, file);
      }
    }
  }

  private allFolderPaths(): string[] {
    if (!this.library) return [];
    return folderPaths(buildTree(this.library, "asc"));
  }
}
