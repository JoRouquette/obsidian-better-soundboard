import { ItemView, WorkspaceLeaf } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { LibraryModel } from "../../util/fileDiscovery";
import type { LibraryFile } from "../../util/externalFiles";
import {
  addEntry,
  applyEvent,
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
import { TopBar } from "./TopBar";
import { FolderList } from "./FolderList";
import { Dock } from "./Dock";

export const VIEW_TYPE_BSB_SOUNDBOARD = "bsb-soundboard-view";

interface SidebarState extends Record<string, unknown> {
  expanded?: string[];
  order?: SortOrder;
}

/** The sidebar: top controls, folder list and dock. */
export default class SidebarView extends ItemView {
  private expanded: string[] = [];
  private order: SortOrder = "asc";
  private query = "";
  private dock: DockEntry[] = [];
  private library?: LibraryModel;
  private filesByPath = new Map<string, LibraryFile>();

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
    return { expanded: [...this.expanded], order: this.order };
  }

  async setState(state: unknown): Promise<void> {
    const raw: Record<string, unknown> =
      state && typeof state === "object" ? (state as Record<string, unknown>) : {};
    this.expanded = parseExpanded(raw.expanded);
    this.order = raw.order === "desc" ? "desc" : "asc";
    this.topBar?.setOrder(this.order);
    this.renderList();
    await Promise.resolve();
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("bsb-sb");
    if (!this.library) this.library = this.plugin.library;
    this.indexFiles();

    this.build();

    this.unsubEngine = this.plugin.engine.on((event) => {
      this.dock = applyEvent(this.dock, event);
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
    this.expanded = pruneExpanded(this.expanded, this.allFolderPaths());
    this.renderList();
  }

  /** Called by the plugin to mirror a volume change made on another slider. */
  syncVolumeSlider(path: string, volume: number, source?: HTMLInputElement): void {
    this.dock = setVolume(this.dock, path, volume);
    this.dockView?.setVolume(path, volume, source);
  }

  // ===== Build and render =====

  private build(): void {
    const { contentEl } = this;
    contentEl.empty();

    this.topBar = new TopBar(
      contentEl,
      {
        onStopAll: () => void this.plugin.stopAllPlayback(),
        onMasterChange: (volume) => {
          this.plugin.settings.masterVolume = volume;
          this.plugin.engine.setMasterVolume(volume);
          this.plugin.requestSave();
        },
        onQueryChange: (query) => {
          this.query = query;
          this.renderList();
        },
        onToggleSort: () => {
          this.order = this.order === "asc" ? "desc" : "asc";
          this.topBar?.setOrder(this.order);
          this.renderList();
          this.app.workspace.requestSaveLayout();
        },
      },
      { master: this.plugin.settings.masterVolume, query: this.query, order: this.order },
    );

    const listEl = contentEl.createDiv({ cls: "bsb-sb-list" });
    this.folderList = new FolderList(listEl, {
      onToggle: (path, open) => {
        this.expanded = setFolderOpen(this.expanded, path, open);
        this.app.workspace.requestSaveLayout();
      },
      onPick: (file) => void this.pick(file),
    });

    const dockEl = contentEl.createDiv({ cls: "bsb-sb-dock" });
    this.dockView = new Dock(dockEl, {
      onToggle: (path) => void this.toggle(path),
      onLoop: (path) => this.toggleLoop(path),
      onVolume: (path, volume, source) => {
        this.dock = setVolume(this.dock, path, volume);
        this.plugin.setVolumeForPathFromSlider(path, volume, source);
      },
      onClose: (path) => void this.close(path),
      onClear: () => void this.clearDock(),
    });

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
      isDocked: (path) => hasEntry(this.dock, path),
      emptyText: searching ? "No matching sound or folder." : "No sound found.",
    });
  }

  private renderDock(): void {
    this.dockView?.render(this.dock);
    this.folderList?.refreshDocked((path) => hasEntry(this.dock, path));
  }

  // ===== Actions =====

  private async startFile(file: LibraryFile): Promise<boolean> {
    const plugin = this.plugin;
    if (!(await plugin.prepareBeforeStartingSingle(file))) return false;
    const pref = plugin.getSoundPref(file.path);
    await plugin.engine.play(file, {
      volume: pref.volume ?? 1,
      loop: plugin.getEffectiveLoopForPath(file.path),
      fadeInMs: pref.fadeInMs ?? plugin.settings.defaultFadeInMs,
      loopEndTrimSeconds: plugin.getLoopEndTrimSecondsForPath(file.path),
      loopDelaySeconds: plugin.getLoopDelaySecondsForPath(file.path),
    });
    return true;
  }

  private async pick(treeFile: TreeFile): Promise<void> {
    const file = this.filesByPath.get(treeFile.path);
    if (!file || hasEntry(this.dock, file.path)) return;
    const pref = this.plugin.getSoundPref(file.path);
    this.dock = addEntry(this.dock, {
      path: file.path,
      name: file.basename,
      loop: this.plugin.getEffectiveLoopForPath(file.path),
      volume: pref.volume ?? 1,
    });
    this.renderDock();
    const started = await this.startFile(file);
    if (!started) {
      this.dock = applyEvent(this.dock, { type: "stop", filePath: file.path, reason: "stopped" });
      this.renderDock();
    }
  }

  private async toggle(path: string): Promise<void> {
    const file = this.filesByPath.get(path);
    const entry = this.dock.find((e) => e.path === path);
    if (!file || !entry) return;
    const action = toggleAction(entry);
    const fadeOut = this.plugin.settings.defaultFadeOutMs;
    const fadeIn = this.plugin.settings.defaultFadeInMs;
    if (action === "pause") {
      await this.plugin.engine.pauseByFile(file, fadeOut);
    } else if (action === "resume") {
      await this.plugin.engine.resumeByFile(file, fadeIn);
    } else {
      const started = await this.startFile(file);
      if (!started) {
        this.dock = applyEvent(this.dock, { type: "stop", filePath: path, reason: "stopped" });
        this.renderDock();
      }
    }
  }

  private toggleLoop(path: string): void {
    const entry = this.dock.find((e) => e.path === path);
    if (!entry) return;
    const loop = !entry.loop;
    this.dock = setLoop(this.dock, path, loop);
    const pref = this.plugin.getSoundPref(path);
    pref.loop = loop;
    this.plugin.setSoundPref(path, pref);
    this.plugin.requestSave();
    this.renderDock();
  }

  private async close(path: string): Promise<void> {
    const file = this.filesByPath.get(path);
    this.dock = closeEntry(this.dock, path);
    this.renderDock();
    if (file) await this.plugin.engine.stopByFile(file, this.plugin.settings.defaultFadeOutMs);
  }

  /** Empties the dock and stops what it held. Stop all alone never empties it. */
  private async clearDock(): Promise<void> {
    const paths = this.dock.map((entry) => entry.path);
    this.dock = clearEntries();
    this.renderDock();
    for (const path of paths) {
      const file = this.filesByPath.get(path);
      if (file) await this.plugin.engine.stopByFile(file, this.plugin.settings.defaultFadeOutMs);
    }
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
