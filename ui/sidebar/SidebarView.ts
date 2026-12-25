import { ItemView, Notice, WorkspaceLeaf } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { LibraryModel } from "../../util/fileDiscovery";
import type { LibraryFile } from "../../util/externalFiles";
import type { DockController } from "./DockController";
import { indexLibrary } from "../../util/libraryIndex";
import { buildTree, filterTree, type SortOrder } from "../../util/libraryTree";
import {
  matchesSearch,
  parseSidebarTab,
  type SidebarTab,
} from "../../util/sidebarTabs";
import {
  parseExpanded,
  pruneExpanded,
  setFolderOpen,
} from "../../util/folderExpansion";
import { folderPaths } from "../../util/libraryTree";
import { bottomInset } from "../../util/bottomInset";
import { TopBar, type MixRow } from "./TopBar";
import {
  globalPauseAction,
  isBlockedByLock,
  type PauseAction,
} from "../../util/globalControls";
import { FolderList } from "./FolderList";
import { Dock } from "./Dock";
import { TagsModal } from "./TagsModal";
import {
  TAG_TYPES,
  orderTags,
  tagNamesOf,
  tagPath,
  withAncestorIds,
} from "../../util/soundTags";
import { formatRemaining, remainingSeconds } from "../../util/remainingTime";
import { Shortcuts } from "./Shortcuts";
import { SceneNameModal } from "./SceneNameModal";
import { existingPaths, isFavorite } from "../../util/collections";
import { bandName, tr } from "../../i18n";

export const VIEW_TYPE_BSB_SOUNDBOARD = "bsb-soundboard-view";

interface SidebarState extends Record<string, unknown> {
  expanded?: string[];
  order?: SortOrder;
  mixOpen?: boolean;
  tab?: SidebarTab;
}

/** The sidebar: top controls, folder list and dock. */
export default class SidebarView extends ItemView {
  private expanded: string[] = [];
  private order: SortOrder = "asc";
  private mixOpen = false;
  private tab: SidebarTab = "folders";
  private query = "";
  private shownPause?: PauseAction;
  private shownDuck?: boolean;
  private shownLock?: boolean;
  private library?: LibraryModel;
  private filesByPath = new Map<string, LibraryFile>();
  /** The dock the plugin owns: this view only draws it. */
  private readonly controller: DockController;

  private topBar?: TopBar;
  private shortcuts?: Shortcuts;
  private folderList?: FolderList;
  private listEl?: HTMLElement;
  private shortcutsEl?: HTMLElement;
  private foldersEl?: HTMLElement;
  private dockView?: Dock;
  private unsubEngine?: () => void;
  private unsubDock?: () => void;
  /** Watches the panel and the bar at the bottom of the window. */
  private bottomObserver?: ResizeObserver;
  private observedBar?: HTMLElement;
  private bottomInsetPx = 0;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(leaf);
    this.controller = plugin.dockController;
  }

  getViewType(): string {
    return VIEW_TYPE_BSB_SOUNDBOARD;
  }

  getDisplayText(): string {
    return tr("sidebar.title");
  }

  getIcon(): string {
    return "music";
  }

  getState(): SidebarState {
    return {
      expanded: [...this.expanded],
      order: this.order,
      mixOpen: this.mixOpen,
      tab: this.tab,
    };
  }

  async setState(state: unknown): Promise<void> {
    const raw: Record<string, unknown> =
      state && typeof state === "object"
        ? (state as Record<string, unknown>)
        : {};
    this.expanded = parseExpanded(raw.expanded);
    this.order = raw.order === "desc" ? "desc" : "asc";
    this.mixOpen = raw.mixOpen === true;
    this.tab = parseSidebarTab(raw.tab);
    this.topBar?.setOrder(this.order);
    this.topBar?.setMixOpen(this.mixOpen);
    this.topBar?.setTab(this.tab);
    this.renderList();
    await Promise.resolve();
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("bsb-sb");
    if (!this.library) this.library = this.plugin.library;
    this.indexFiles();

    this.build();

    // Sounds started from a note button while no view was open get their row now.
    this.controller.adoptRunning();
    this.renderDock();

    // The remaining time of the rows that play follows the engine once a second.
    this.registerInterval(
      window.setInterval(() => this.updateRemaining(), 1000),
    );

    this.watchBottomBar();

    this.unsubEngine = this.plugin.engine.on(() =>
      this.refreshGlobalControls(),
    );
    // Last, so that a failure above never leaves a listener without its onClose.
    this.unsubDock?.();
    this.unsubDock = this.controller.subscribe(() => this.renderDock());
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
    this.unsubDock?.();
    this.unsubDock = undefined;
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
    const bar =
      this.contentEl.doc.querySelector<HTMLElement>(".status-bar") ?? undefined;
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
  syncVolumeSlider(
    path: string,
    volume: number,
    source?: HTMLInputElement,
  ): void {
    this.dockView?.setVolume(path, volume, source);
  }

  /** Called by the plugin when the tags or the tags of a sound change. */
  refreshTags(): void {
    this.topBar?.setMix(this.mixRows());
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

    const pause = globalPauseAction(
      this.plugin.engine.getGlobalPlaybackState(),
    );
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

    const pause = globalPauseAction(
      this.plugin.engine.getGlobalPlaybackState(),
    );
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
        onMixVolume: (bandId, volume) =>
          this.plugin.setBandVolumeFromSlider(bandId, volume),
        onMixRandom: (kind, id) =>
          this.random(
            `${kind}:${id}`,
            kind === "band" ? this.pathsInBand(id) : this.pathsWithTag(id),
          ),
        onMixToggle: (open) => {
          if (open === this.mixOpen) return;
          this.mixOpen = open;
          this.app.workspace.requestSaveLayout();
        },
        onSelectTab: (tab) => this.selectTab(tab),
        onOpenPage: () => {
          void this.plugin.activatePageView();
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
        mix: this.mixRows(),
        tab: this.tab,
      },
    );

    const listEl = contentEl.createDiv({
      cls: "bsb-sb-list",
      attr: { role: "tabpanel" },
    });
    this.listEl = listEl;
    this.shortcutsEl = listEl.createDiv({ cls: "bsb-sb-shortcuts" });
    this.shortcuts = new Shortcuts(
      this.shortcutsEl,
      {
        onPick: (path) => this.run(this.controller.pickPath(path, true)),
        onLaunch: (id) => this.run(this.plugin.launchScene(id)),
        onEditScene: (id) => this.editScene(id),
      },
    );
    this.foldersEl = listEl.createDiv({ cls: "bsb-sb-folders" });
    this.folderList = new FolderList(
      this.foldersEl,
      {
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
      },
    );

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

  private selectTab(tab: SidebarTab): void {
    if (tab === this.tab) return;
    this.tab = tab;
    this.topBar?.setTab(tab);
    this.renderList();
    this.listEl?.scrollTo({ top: 0 });
    this.app.workspace.requestSaveLayout();
  }

  private renderList(): void {
    if (!this.folderList || !this.library) return;
    this.foldersEl?.toggle(this.tab === "folders");
    this.shortcutsEl?.toggle(this.tab !== "folders");
    // A sound is found by its name or by the name of one of its tags.
    const tags = this.plugin.getSoundTags();
    const tree = filterTree(
      buildTree(this.library, this.order),
      this.query,
      (file) => tagNamesOf(this.plugin.getTagIdsForPath(file.path), tags),
    );
    const searching = this.query.trim() !== "";
    this.folderList.render(tree, {
      expanded: this.expanded,
      forceOpen: searching,
      isDocked: (path) => this.controller.isGreyedOut(path),
      isFavorite: (path) => this.isFavoritePath(path),
      emptyText: searching ? tr("sidebar.noMatch") : tr("sidebar.noSound"),
    });
    this.renderShortcuts();
  }

  /** The list of the tab shown, outside the folders, narrowed by the search. */
  private renderShortcuts(): void {
    if (!this.shortcuts || this.tab === "folders") return;
    const collections = this.plugin.getCollections();
    const tags = this.plugin.getSoundTags();
    const has = (path: string) => this.filesByPath.has(path);
    const named = (paths: readonly string[]) =>
      existingPaths(paths, has)
        .map((path) => ({
          path,
          name: this.filesByPath.get(path)?.basename ?? path,
        }))
        .filter((sound) =>
          matchesSearch(
            this.query,
            sound.name,
            [tagNamesOf(this.plugin.getTagIdsForPath(sound.path), tags)],
          ),
        );
    const emptyText =
      this.query.trim() !== ""
        ? tr("sidebar.noMatch")
        : this.tab === "favorites"
          ? tr("sidebar.noFavorite")
          : this.tab === "recents"
            ? tr("sidebar.noRecent")
            : tr("sidebar.noScene");
    this.shortcuts.render(this.tab, {
      favorites: named(collections.favorites),
      recents: named(collections.recents),
      scenes: collections.scenes
        .filter((scene) => matchesSearch(this.query, scene.name))
        .map((scene) => ({
          id: scene.id,
          name: scene.name,
          available: existingPaths(scene.paths, has).length,
        })),
      isDocked: (path) => this.controller.isGreyedOut(path),
      emptyText,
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
      const progress =
        running && !entry.loop
          ? this.plugin.engine.getPathProgress(entry.path)
          : null;
      const left = progress
        ? remainingSeconds(progress.elapsedSeconds, progress.durationSeconds)
        : null;
      this.dockView.setRemaining(
        entry.path,
        left === null ? "" : `-${formatRemaining(left)}`,
      );
    }
  }

  private random(scope: string, paths: readonly string[]): void {
    this.controller.playRandom(scope, paths, (promise) => this.run(promise));
  }

  /** Rows of the Mix band: the default bands, the bands of the user, then the sort tags. */
  private mixRows(): MixRow[] {
    const volumes = this.plugin.getBandVolumes();
    const rows: MixRow[] = TAG_TYPES.map((type) => ({
      kind: "band" as const,
      id: type,
      name: bandName(type),
      title: tr("sidebar.bandTitle", { band: bandName(type) }),
      volume: volumes[type],
    }));
    for (const band of this.plugin.getUserBands()) {
      rows.push({
        kind: "band",
        id: band.id,
        name: band.name,
        title: `${band.name} (${tr(`bandType.${band.type}`)})`,
        volume: band.volume,
      });
    }
    const tags = this.plugin.getSoundTags();
    for (const { tag } of orderTags(tags)) {
      rows.push({
        kind: "tag",
        id: tag.id,
        name: tag.name,
        title: tr("sidebar.tagName", { name: tagPath(tags, tag.id) }),
      });
    }
    return rows;
  }

  /** The sounds of a band: those whose active band it is, the scope of its slider. */
  private pathsInBand(bandId: string): string[] {
    return [...this.filesByPath.keys()].filter(
      (path) => this.plugin.getActiveBandForPath(path).id === bandId,
    );
  }

  private pathsWithTag(tagId: string): string[] {
    const tags = this.plugin.getSoundTags();
    return [...this.filesByPath.keys()].filter((path) =>
      withAncestorIds(tags, this.plugin.getTagIdsForPath(path)).includes(tagId),
    );
  }

  /** Runs a handler promise so that an engine error never goes unhandled. */
  private run(promise: Promise<unknown>): void {
    promise.catch((err: unknown) => {
      console.error("Better Soundboard: sidebar action failed:", err);
    });
  }

  private saveDockAsScene(): void {
    const paths = this.controller.paths();
    if (paths.length === 0) return;
    new SceneNameModal(this.app, {
      title: tr("dock.saveDock"),
      name: "",
      submitLabel: tr("common.save"),
      onSubmit: (name) => {
        const scene = this.plugin.saveScene(name, paths);
        if (!scene) return;
        // The new scene shows up at once: a search could filter it out.
        this.query = "";
        this.topBar?.clearSearch();
        this.selectTab("scenes");
        this.renderList();
        new Notice(tr("sidebar.sceneSaved", { name: scene.name }));
      },
    }).open();
  }

  private editScene(id: string): void {
    const scene = this.plugin
      .getCollections()
      .scenes.find((entry) => entry.id === id);
    if (!scene) return;
    new SceneNameModal(this.app, {
      title: tr("page.scene"),
      name: scene.name,
      submitLabel: tr("common.rename"),
      onSubmit: (name) => this.plugin.renameSceneById(id, name),
      onDelete: () => this.plugin.removeSceneById(id),
    }).open();
  }

  // ===== Library =====

  private indexFiles(): void {
    this.filesByPath = indexLibrary(this.library);
  }

  private allFolderPaths(): string[] {
    if (!this.library) return [];
    return folderPaths(buildTree(this.library, "asc"));
  }
}
