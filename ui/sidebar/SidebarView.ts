import { ItemView, Notice, WorkspaceLeaf } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { LibraryModel } from "../../util/fileDiscovery";
import type { LibraryFile } from "../../util/externalFiles";
import { DockController } from "./DockController";
import { buildTree, filterTree, type SortOrder } from "../../util/libraryTree";
import { isExpanded, parseExpanded, pruneExpanded, setFolderOpen } from "../../util/folderExpansion";
import { folderPaths } from "../../util/libraryTree";
import { bottomInset } from "../../util/bottomInset";
import { TopBar } from "./TopBar";
import { globalPauseAction, isBlockedByLock, type PauseAction } from "../../util/globalControls";
import { FolderList } from "./FolderList";
import { Dock } from "./Dock";
import { TagsModal } from "./TagsModal";
import { principalTag, tagNamesOf } from "../../util/soundTags";
import { formatRemaining, remainingSeconds } from "../../util/remainingTime";
import { Shortcuts, type ShortcutSection } from "./Shortcuts";
import { SceneNameModal } from "./SceneNameModal";
import { existingPaths, isFavorite, type Scene } from "../../util/collections";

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
  private query = "";
  private shownPause?: PauseAction;
  private shownDuck?: boolean;
  private shownLock?: boolean;
  private library?: LibraryModel;
  private filesByPath = new Map<string, LibraryFile>();
  /** The rows of this view and the rules that start and stop them. */
  private readonly controller: DockController;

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
    this.controller = new DockController({
      plugin,
      file: (path) => this.filesByPath.get(path),
      hasLibrary: () => this.filesByPath.size > 0,
      notify: (message) => {
        new Notice(message);
      },
      changed: () => this.renderDock(),
    });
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

    this.controller.adoptRunning();
    this.controller.restore();
    this.renderDock();

    // The remaining time of the rows that play follows the engine once a second.
    this.registerInterval(window.setInterval(() => this.updateRemaining(), 1000));

    this.watchBottomBar();

    this.unsubEngine = this.plugin.engine.on((event) => {
      this.refreshGlobalControls();
      this.controller.handleEvent(event);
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
    this.controller.restore();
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
    this.controller.setVolume(path, volume);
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
        onMixRandom: (tagId) => this.random(`tag:${tagId}`, this.pathsWithTag(tagId)),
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
      onPick: (path) => this.run(this.controller.pickPath(path, true)),
      onLaunch: (id) => this.run(this.plugin.launchScene(id)),
      onEditScene: (id) => this.editScene(id),
    });
    this.folderList = new FolderList(listEl.createDiv({ cls: "bsb-sb-folders" }), {
      onFavorite: (path) => this.plugin.toggleFavoritePath(path),
      onRandom: (scope, files) =>
        this.random(
          scope,
          files.map((file) => file.path),
        ),
      onToggle: (path, open) => {
        this.expanded = setFolderOpen(this.expanded, path, open);
        this.app.workspace.requestSaveLayout();
      },
      onPick: (file) => this.run(this.controller.pickPath(file.path)),
      onMenu: (file) => {
        const name = this.filesByPath.get(file.path)?.basename ?? file.name;
        new TagsModal(this.app, this.plugin, file.path, name).open();
      },
    });

    const dockEl = contentEl.createDiv({ cls: "bsb-sb-dock" });
    this.dockView = new Dock(dockEl, {
      onToggle: (path) => this.run(this.controller.toggle(path)),
      onLoop: (path) => this.controller.toggleLoop(path),
      onVolume: (path, volume, source) => {
        this.controller.setVolume(path, volume);
        this.plugin.setVolumeForPathFromSlider(path, volume, source);
      },
      onClose: (path) => {
        if (isBlockedByLock("close", this.plugin.isLocked())) return;
        this.run(this.controller.close(path));
      },
      onClear: () => {
        if (isBlockedByLock("clear", this.plugin.isLocked())) return;
        this.run(this.controller.clear());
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
      isDocked: (path) => this.controller.isGreyedOut(path),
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
      isDocked: (path) => this.controller.isGreyedOut(path),
    });
  }

  private isFavoritePath(path: string): boolean {
    return isFavorite(this.plugin.getCollections().favorites, path);
  }

  private renderDock(): void {
    this.dockView?.render(this.controller.entries);
    this.folderList?.refreshDocked((path) => this.controller.isGreyedOut(path));
    this.shortcuts?.refreshDocked((path) => this.controller.isGreyedOut(path));
    this.updateRemaining();
  }

  /** Time left of the rows that play or are paused and do not loop. */
  private updateRemaining(): void {
    if (!this.dockView) return;
    for (const entry of this.controller.entries) {
      const running = entry.state === "playing" || entry.state === "paused";
      const progress = running && !entry.loop ? this.plugin.engine.getPathProgress(entry.path) : null;
      const left = progress ? remainingSeconds(progress.elapsedSeconds, progress.durationSeconds) : null;
      this.dockView.setRemaining(entry.path, left === null ? "" : `-${formatRemaining(left)}`);
    }
  }

  private random(scope: string, paths: readonly string[]): void {
    this.controller.playRandom(scope, paths, (promise) => this.run(promise));
  }

  private pathsWithTag(tagId: string): string[] {
    // Same scope as the slider of the tag: the sounds whose main tag it is.
    const tags = this.plugin.getSoundTags();
    return [...this.filesByPath.keys()].filter(
      (path) => principalTag(this.plugin.getTagIdsForPath(path), tags)?.id === tagId,
    );
  }

  /** Runs a handler promise so that an engine error never goes unhandled. */
  private run(promise: Promise<unknown>): void {
    promise.catch((err: unknown) => {
      console.error("Better Soundboard: sidebar action failed:", err);
    });
  }

  /** A sound started from outside the list (Quick play): same rules, and a row in the dock. */
  playPath(path: string): Promise<boolean> {
    return this.controller.playPath(path);
  }

  /** A sound of the dock was renamed or moved in the vault: its row follows the file. */
  renameDockPath(oldPath: string, newPath: string, isFolder: boolean): void {
    this.controller.renameDockPath(oldPath, newPath, isFolder);
  }

  /** Starts every sound of a scene (see the controller for the rules). */
  launchScene(scene: Scene): Promise<void> {
    return this.controller.launchScene(scene, (promise) => this.run(promise));
  }

  private saveDockAsScene(): void {
    const paths = this.controller.paths();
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
