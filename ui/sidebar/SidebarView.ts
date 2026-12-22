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
  renameEntries,
  hasEntry,
  setLoop,
  setVolume,
  toggleAction,
  type DockEntry,
} from "../../util/dockState";
import { buildTree, filterTree, type SortOrder, type TreeFile } from "../../util/libraryTree";
import { isExpanded, parseExpanded, pruneExpanded, setFolderOpen } from "../../util/folderExpansion";
import { folderPaths } from "../../util/libraryTree";
import { singleFadeOutMs } from "../../util/fades";
import { bottomInset } from "../../util/bottomInset";
import { TopBar } from "./TopBar";
import { globalPauseAction, isBlockedByLock, type PauseAction } from "../../util/globalControls";
import { FolderList } from "./FolderList";
import { Dock } from "./Dock";
import { TagsModal } from "./TagsModal";
import { ambiencesToLeave, principalTag, tagNamesOf } from "../../util/soundTags";
import { nextRandom } from "../../util/randomPick";
import { formatRemaining, remainingSeconds } from "../../util/remainingTime";
import { Shortcuts, type ShortcutSection } from "./Shortcuts";
import { SceneNameModal } from "./SceneNameModal";
import {
  dockPathsOf,
  existingPaths,
  isFavorite,
  mergeDockPaths,
  restoreDockEntries,
  type Scene,
} from "../../util/collections";

export const VIEW_TYPE_BSB_SOUNDBOARD = "bsb-soundboard-view";

interface SidebarState extends Record<string, unknown> {
  expanded?: string[];
  order?: SortOrder;
  mixOpen?: boolean;
  /** The open sections of the shortcuts (favorites, recents, scenes). */
  sections?: string[];
}

/** The sidebar: top controls, folder list and dock. */
export default class SidebarView extends ItemView {
  private expanded: string[] = [];
  private order: SortOrder = "asc";
  private mixOpen = false;
  private sections: string[] = [];
  /** Set once the saved dock was read; before that, the dock is never written back. */
  private dockRestored = false;
  private query = "";
  private dock: DockEntry[] = [];
  private shownPause?: PauseAction;
  private shownDuck?: boolean;
  private shownLock?: boolean;
  private library?: LibraryModel;
  private filesByPath = new Map<string, LibraryFile>();
  private readonly starting = new Set<string>();
  /** What the dice already played, per folder or tag. Kept while the view is open. */
  private readonly randomMemory = new Map<string, string[]>();

  private topBar?: TopBar;
  private shortcuts?: Shortcuts;
  private folderList?: FolderList;
  private dockView?: Dock;
  private unsubEngine?: () => void;
  /** Watches the panel and the bar at the bottom of the window. */
  private bottomObserver?: ResizeObserver;
  private observedBar?: HTMLElement;
  private bottomInsetPx = 0;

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
    return {
      expanded: [...this.expanded],
      order: this.order,
      mixOpen: this.mixOpen,
      sections: [...this.sections],
    };
  }

  async setState(state: unknown): Promise<void> {
    const raw: Record<string, unknown> =
      state && typeof state === "object" ? (state as Record<string, unknown>) : {};
    this.expanded = parseExpanded(raw.expanded);
    this.order = raw.order === "desc" ? "desc" : "asc";
    this.mixOpen = raw.mixOpen === true;
    this.sections = parseExpanded(raw.sections);
    this.topBar?.setOrder(this.order);
    this.topBar?.setMixOpen(this.mixOpen);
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
    this.restoreDock();
    this.renderDock();

    // The remaining time of the rows that play follows the engine once a second.
    this.registerInterval(window.setInterval(() => this.updateRemaining(), 1000));

    this.watchBottomBar();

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
    this.bottomObserver?.disconnect();
    this.bottomObserver = undefined;
    this.observedBar = undefined;
    this.bottomInsetPx = 0;
    this.contentEl.style.removeProperty("--bsb-bottom-inset");
    this.unsubEngine?.();
    this.unsubEngine = undefined;
    this.dockView?.clear();
    this.contentEl.removeClass("bsb-sb");
    await Promise.resolve();
  }

  /**
   * A bar at the bottom of the window (the status bar, with some themes) can sit on top of
   * the panel. How much it covers is measured and handed to the stylesheet, so that the
   * last controls of the dock stay in view.
   */
  private watchBottomBar(): void {
    const win = this.contentEl.win as Window & typeof globalThis;
    const update = () => this.updateBottomInset();
    this.bottomObserver = new win.ResizeObserver(update);
    // The padding changes the content box, not the border box: it must not wake the observer.
    this.bottomObserver.observe(this.contentEl, { box: "border-box" });
    this.registerDomEvent(win, "resize", update);
    this.registerEvent(this.app.workspace.on("layout-change", update));
    this.registerEvent(this.app.workspace.on("css-change", update));
    update();
  }

  private updateBottomInset(): void {
    if (!this.bottomObserver) return;
    const bar = this.contentEl.doc.querySelector<HTMLElement>(".status-bar") ?? undefined;
    if (bar !== this.observedBar) {
      if (this.observedBar) this.bottomObserver?.unobserve(this.observedBar);
      if (bar) this.bottomObserver?.observe(bar);
      this.observedBar = bar;
    }
    const inset = bottomInset(
      this.contentEl.getBoundingClientRect(),
      bar ? bar.getBoundingClientRect() : null,
    );
    if (inset === this.bottomInsetPx) return;
    this.bottomInsetPx = inset;
    this.contentEl.style.setProperty("--bsb-bottom-inset", `${inset}px`);
  }

  /** Called by the plugin when the library changes. */
  setLibrary(library: LibraryModel): void {
    this.library = library;
    this.indexFiles();
    this.restoreDock();
    this.renderDock();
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

  /** Called by the plugin when the favourites, recents or scenes change. */
  refreshCollections(): void {
    this.renderShortcuts();
    this.folderList?.refreshFavorites((path) => this.isFavoritePath(path));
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
        onTogglePause: () => this.run(this.plugin.togglePauseAll(true)),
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
        onMixRandom: (tagId) => this.playRandom(`tag:${tagId}`, this.pathsWithTag(tagId)),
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
    this.shortcuts = new Shortcuts(listEl.createDiv({ cls: "bsb-sb-shortcuts" }), {
      onToggleSection: (section: ShortcutSection, open: boolean) => {
        this.sections = setFolderOpen(this.sections, section, open);
        this.app.workspace.requestSaveLayout();
      },
      isOpen: (section) => isExpanded(this.sections, section),
      onPick: (path) => this.run(this.pickPath(path, true)),
      onLaunch: (id) => this.run(this.plugin.launchScene(id)),
      onEditScene: (id) => this.editScene(id),
    });
    this.folderList = new FolderList(listEl.createDiv({ cls: "bsb-sb-folders" }), {
      onFavorite: (path) => this.plugin.toggleFavoritePath(path),
      onRandom: (scope, files) =>
        this.playRandom(
          scope,
          files.map((file) => file.path),
        ),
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
      onSaveScene: () => this.saveDockAsScene(),
    });
    this.dockView.setLocked(this.plugin.isLocked());

    this.renderList();
    this.renderDock();
  }

  private renderList(): void {
    if (!this.folderList || !this.library) return;
    // A sound is found by its name or by the name of one of its tags.
    const tags = this.plugin.getSoundTags();
    const tree = filterTree(buildTree(this.library, this.order), this.query, (file) =>
      tagNamesOf(this.plugin.getTagIdsForPath(file.path), tags),
    );
    const searching = this.query.trim() !== "";
    this.folderList.render(tree, {
      expanded: this.expanded,
      forceOpen: searching,
      isDocked: (path) => this.isGreyedOut(path),
      isFavorite: (path) => this.isFavoritePath(path),
      emptyText: searching ? "No matching sound or folder." : "No sound found.",
    });
    this.renderShortcuts();
  }

  /** Favourites, recents and scenes; hidden while a search is active. */
  private renderShortcuts(): void {
    if (!this.shortcuts) return;
    const collections = this.plugin.getCollections();
    const searching = this.query.trim() !== "";
    const has = (path: string) => this.filesByPath.has(path);
    const named = (paths: readonly string[]) =>
      existingPaths(paths, has).map((path) => ({
        path,
        name: this.filesByPath.get(path)?.basename ?? path,
      }));
    this.shortcuts.render({
      favorites: searching ? [] : named(collections.favorites),
      recents: searching ? [] : named(collections.recents),
      scenes: searching
        ? []
        : collections.scenes.map((scene) => ({
            id: scene.id,
            name: scene.name,
            available: existingPaths(scene.paths, has).length,
          })),
      isDocked: (path) => this.isGreyedOut(path),
    });
  }

  private isFavoritePath(path: string): boolean {
    return isFavorite(this.plugin.getCollections().favorites, path);
  }

  private renderDock(): void {
    this.dockView?.render(this.dock);
    this.folderList?.refreshDocked((path) => this.isGreyedOut(path));
    this.shortcuts?.refreshDocked((path) => this.isGreyedOut(path));
    this.updateRemaining();
  }

  /** Time left of the rows that play or are paused and do not loop. */
  private updateRemaining(): void {
    if (!this.dockView) return;
    for (const entry of this.dock) {
      const running = entry.state === "playing" || entry.state === "paused";
      const progress = running && !entry.loop ? this.plugin.engine.getPathProgress(entry.path) : null;
      const left = progress ? remainingSeconds(progress.elapsedSeconds, progress.durationSeconds) : null;
      this.dockView.setRemaining(entry.path, left === null ? "" : `-${formatRemaining(left)}`);
    }
  }

  // ===== Random =====

  private pathsWithTag(tagId: string): string[] {
    // Same scope as the slider of the tag: the sounds whose main tag it is.
    const tags = this.plugin.getSoundTags();
    return [...this.filesByPath.keys()].filter(
      (path) => principalTag(this.plugin.getTagIdsForPath(path), tags)?.id === tagId,
    );
  }

  /**
   * Plays one sound of the scope that did not play yet. A music or ambience that is
   * in the dock cannot start again: it is skipped, but it stays in the memory.
   */
  private playRandom(scope: string, paths: readonly string[]): void {
    const inLibrary = paths.filter((path) => this.filesByPath.has(path));
    const memory = this.randomMemory.get(scope) ?? [];
    const pick = nextRandom(
      inLibrary,
      memory,
      Math.random,
      inLibrary.filter((path) => this.isGreyedOut(path)),
    );
    if (!pick) {
      new Notice(
        inLibrary.length > 0
          ? "Better Soundboard: everything here is already in the dock."
          : "Better Soundboard: no sound to play here.",
      );
      return;
    }
    // Remembered at once, so two quick clicks do not draw the same sound;
    // forgotten again when the sound did not start.
    this.randomMemory.set(scope, pick.played);
    this.run(
      this.pickPath(pick.path).then((started) => {
        if (started) return;
        const current = this.randomMemory.get(scope) ?? [];
        this.randomMemory.set(
          scope,
          current.filter((path) => path !== pick.path),
        );
      }),
    );
  }

  /**
   * The saved rows come back as stopped rows once the library is known;
   * nothing starts by itself. A saved sound the library does not hold is kept.
   */
  private restoreDock(): void {
    if (this.dockRestored || this.filesByPath.size === 0) return;
    this.dockRestored = true;
    const rows = restoreDockEntries(this.plugin.getCollections().dockPaths, (path) => {
      const file = this.filesByPath.get(path);
      if (!file) return undefined;
      return {
        name: file.basename,
        loop: this.plugin.getEffectiveLoopForPath(path),
        volume: this.plugin.getSoundPref(path).volume ?? 1,
      };
    });
    for (const row of rows) {
      if (!hasEntry(this.dock, row.path)) this.dock = [...this.dock, row];
    }
  }

  private saveDock(): void {
    if (!this.dockRestored) return;
    this.plugin.setDockPaths(
      mergeDockPaths(
        dockPathsOf(this.dock),
        this.plugin.getCollections().dockPaths,
        (path) => this.filesByPath.has(path),
      ),
    );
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

  /**
   * Starts a sound with its saved settings. Returns false when nothing plays:
   * stop all pressed meanwhile, or the engine failed.
   */
  private async startFile(
    file: LibraryFile,
    options: { replaceAmbiences?: boolean; skipExclusive?: boolean } = {},
  ): Promise<boolean> {
    const { replaceAmbiences = true, skipExclusive = false } = options;
    const plugin = this.plugin;
    // An effect can start again while it plays: only the others wait for their loading.
    const guarded = plugin.getCategoryForPath(file.path) !== "effect";
    if (guarded) {
      if (this.starting.has(file.path)) return false;
      this.starting.add(file.path);
    }
    try {
      if (!(await plugin.prepareBeforeStartingSingle(file, false, skipExclusive))) return false;
      await plugin.engine.play(file, {
        volume: plugin.getEffectiveVolumeForPath(file.path),
        loop: this.dock.find((e) => e.path === file.path)?.loop ?? plugin.getEffectiveLoopForPath(file.path),
        fadeInMs: this.fadeInMs(file.path),
      });
      // Stop all pressed while the sound was loading: the engine drops it without an event.
      if (plugin.engine.getPathPlaybackState(file.path) === "none") return false;
      // The other ambiences leave only once this one really plays.
      if (replaceAmbiences) plugin.replaceOtherAmbiences(file.path);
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
    await this.pickPath(treeFile.path);
  }

  /** A sound started from outside the list (Quick play): same rules, and a row in the dock. */
  async playPath(path: string): Promise<boolean> {
    const file = this.filesByPath.get(path);
    // Unknown to this view (root file, JSON playlist track, library not loaded): the caller plays it.
    if (!file) return false;
    if (this.isGreyedOut(path)) {
      new Notice(`Better Soundboard: ${file.basename} is already in the dock, use its row.`);
      return true;
    }
    await this.pickPath(path);
    return true;
  }

  /** A sound of the dock was renamed or moved in the vault: its row follows the file. */
  renameDockPath(oldPath: string, newPath: string, isFolder: boolean): void {
    // A row that plays keeps its path: the engine knows the sound under the old one.
    const next = this.dock.flatMap((entry) =>
      entry.state === "playing" || entry.state === "paused"
        ? [entry]
        : renameEntries([entry], oldPath, newPath, isFolder),
    );
    if (JSON.stringify(next) === JSON.stringify(this.dock)) return;
    this.dock = next;
    this.renderDock();
    this.saveDock();
  }


  /** A click on a sound of the list, of the favourites or of the recents. */
  private async pickPath(path: string, fromShortcuts = false): Promise<boolean> {
    const file = this.filesByPath.get(path);
    if (!file) return false;
    if (this.isGreyedOut(file.path)) return false;
    const pref = this.plugin.getSoundPref(file.path);
    this.dock = addEntry(this.dock, {
      path: file.path,
      name: file.basename,
      loop: this.plugin.getEffectiveLoopForPath(file.path),
      volume: pref.volume ?? 1,
    });
    this.renderDock();
    this.saveDock();
    const started = await this.startFile(file);
    if (!started) {
      this.markNotStarted(file.path);
      return false;
    }
    // A click on the recents or favourites must not move the list under the cursor.
    this.plugin.recordRecent(file.path, !fromShortcuts);
    return true;
  }

  // ===== Scenes =====

  /**
   * Starts every sound of a scene with its saved volume and main tag. The
   * ambiences that are not in the scene leave (when the setting is on); the
   * ambiences of the scene play together.
   */
  async launchScene(scene: Scene): Promise<void> {
    const plugin = this.plugin;
    if (this.filesByPath.size === 0) {
      new Notice("Better Soundboard: the library is still loading, try again in a moment.");
      return;
    }
    const paths = scene.paths.filter((path) => this.filesByPath.has(path));
    if (paths.length === 0) {
      new Notice(`Scene ${scene.name}: none of its sounds is in the library.`);
      return;
    }
    const missing = scene.paths.length - paths.length;
    if (missing > 0) new Notice(`Scene ${scene.name}: ${missing} sound(s) not found, skipped.`);

    // With exclusive playback the scene cuts the other sounds once, then its own sounds start together.
    // The lock keeps every playing sound: nothing is cut implicitly.
    if (plugin.isLocked()) {
      // The scene only adds its sounds.
    } else if (plugin.settings.exclusivePlayback) {
      await plugin.engine.stopAll(plugin.settings.defaultFadeOutMs);
    } else if (plugin.settings.replaceAmbience) {
      // An ambience still loading is not in the engine yet: the dock rows count too.
      const running = [
        ...plugin.engine.getPlayingFilePaths().map((path) => ({ path, state: "playing" })),
        ...this.dock,
      ];
      for (const path of ambiencesToLeave(running, paths, (p) => plugin.getCategoryForPath(p))) {
        const other = this.filesByPath.get(path);
        if (other) this.run(plugin.engine.stopByFile(other, this.fadeOutMs()));
      }
    }
    const paused = paths.filter((path) => this.dock.some((e) => e.path === path && e.state === "paused"));
    if (paused.length > 0) {
      new Notice(`Scene ${scene.name}: ${paused.length} sound(s) stay paused, resume them with Pause.`);
    }
    await Promise.allSettled(paths.map((path) => this.playForScene(path)));
  }

  /** A sound that already plays or is paused stays as it is; any other row starts again. */
  private async playForScene(path: string): Promise<void> {
    const file = this.filesByPath.get(path);
    if (!file) return;
    const entry = this.dock.find((e) => e.path === path);
    if (entry && (entry.state === "playing" || entry.state === "paused")) return;
    this.dock = addEntry(this.dock, {
      path,
      name: file.basename,
      loop: this.plugin.getEffectiveLoopForPath(path),
      volume: this.plugin.getSoundPref(path).volume ?? 1,
    });
    this.renderDock();
    this.saveDock();
    const started = await this.startFile(file, { replaceAmbiences: false, skipExclusive: true });
    if (!started) this.markNotStarted(path);
  }

  private saveDockAsScene(): void {
    const paths = dockPathsOf(this.dock);
    if (paths.length === 0) return;
    new SceneNameModal(this.app, {
      title: "Save the dock as a scene",
      name: "",
      submitLabel: "Save",
      onSubmit: (name) => {
        const scene = this.plugin.saveScene(name, paths);
        if (!scene) return;
        // The new scene shows up at once.
        this.sections = setFolderOpen(this.sections, "scenes", true);
        this.app.workspace.requestSaveLayout();
        this.renderShortcuts();
        new Notice(`Scene saved: ${scene.name}`);
      },
    }).open();
  }

  private editScene(id: string): void {
    const scene = this.plugin.getCollections().scenes.find((entry) => entry.id === id);
    if (!scene) return;
    new SceneNameModal(this.app, {
      title: "Scene",
      name: scene.name,
      submitLabel: "Rename",
      onSubmit: (name) => this.plugin.renameSceneById(id, name),
      onDelete: () => this.plugin.removeSceneById(id),
    }).open();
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
    this.saveDock();
    if (file) await this.plugin.engine.stopByFile(file, this.fadeOutMs());
  }

  /** Empties the dock and stops what it held. Stop all alone never empties it. */
  private async clearDock(): Promise<void> {
    const paths = this.dock.map((entry) => entry.path);
    this.dock = clearEntries();
    this.renderDock();
    this.saveDock();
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
