import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { buildTree, treeFiles, type TreeFile } from "../../util/libraryTree";
import {
  libraryView,
  LIBRARY_MODES,
  MAX_ROWS,
  type LibraryMode,
  type LibraryView,
} from "../../util/libraryView";
import { focusTarget, navigate, type NavAction } from "../../util/treeNav";
import type IsolatedPlayer from "./IsolatedPlayer";
import RenameSound from "./RenameSound";
import SoundDetail from "./SoundDetail";

const MODE_LABELS: Record<LibraryMode, string> = {
  all: "All sounds",
  favorites: "Favorites",
  recent: "Recent",
};

const NAV_KEYS = new Set([
  "ArrowDown",
  "ArrowUp",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "Enter",
]);

interface PanelElements {
  search: HTMLInputElement;
  modes: Map<LibraryMode, HTMLButtonElement>;
  tags: HTMLElement;
  status: HTMLElement;
  empty: HTMLElement;
  tree: HTMLElement;
  detailEmpty: HTMLElement;
  detail: HTMLElement;
}

/** The row an event came from, found by the path it carries. */
function rowOf(target: EventTarget | null): HTMLElement | null {
  const element = target as HTMLElement | null;
  return element?.closest<HTMLElement>("[data-path]") ?? null;
}

/**
 * The Library panel of the setup page: a searchable tree of the sounds on the
 * left and the details of the selected sound on the right. It reads the
 * library and the collections; the only thing it writes is the favourites.
 */
export default class LibraryPanel extends Component {
  private query = "";
  private tagIds: string[] = [];
  private readonly open = new Set<string>();
  private selected: string | undefined;
  private known = new Map<string, TreeFile>();
  private shown: LibraryView = {
    rows: [],
    total: 0,
    capped: false,
    soundCount: 0,
  };
  private tagSignature = "";
  private rendering = false;
  private soundDetail: SoundDetail | undefined;
  private renamePanel: RenameSound | undefined;
  /** A renamed sound: kept selected until the library lists it under its new path. */
  private pending: { from: string; to: string } | undefined;
  /** A row that gets the focus as soon as the library lists it. */
  private focusOnList: string | undefined;
  private els: PanelElements | undefined;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
    private readonly player: IsolatedPlayer,
    private mode: LibraryMode,
    private readonly onModeChange: (mode: LibraryMode) => void,
  ) {
    super();
  }

  onload(): void {
    const root = this.host.createDiv({ cls: "bsb-pg-lib" });

    const controls = root.createDiv({ cls: "bsb-pg-lib-controls" });
    const search = controls.createEl("input", {
      cls: "bsb-pg-lib-search",
      type: "search",
      attr: {
        placeholder: "Search by name or tag",
        "aria-label": "Search sounds",
      },
    });
    const modeGroup = controls.createDiv({
      cls: "bsb-pg-lib-modes",
      attr: { role: "group", "aria-label": "Show" },
    });
    const modes = new Map<LibraryMode, HTMLButtonElement>();
    for (const mode of LIBRARY_MODES) {
      const button = modeGroup.createEl("button", {
        cls: "bsb-pg-lib-mode",
        text: MODE_LABELS[mode],
        attr: { type: "button" },
      });
      modes.set(mode, button);
      this.registerDomEvent(button, "click", () => this.chooseMode(mode));
    }
    const tags = controls.createEl("fieldset", { cls: "bsb-pg-lib-tags" });
    tags.createEl("legend", { text: "Filter by tags" });

    const status = root.createDiv({
      cls: "bsb-pg-lib-status",
      attr: { role: "status" },
    });
    const renameHost = root.createDiv({ cls: "bsb-pg-lib-renamehost" });
    const body = root.createDiv({ cls: "bsb-pg-lib-body" });
    const list = body.createDiv({ cls: "bsb-pg-lib-list" });
    const empty = list.createEl("p", { cls: "bsb-pg-lib-empty" });
    const tree = list.createDiv({
      cls: "bsb-pg-lib-tree",
      attr: { role: "tree", "aria-label": "Sounds" },
    });

    const aside = body.createDiv({
      cls: "bsb-pg-lib-detail",
      attr: { role: "region", "aria-label": "Sound details" },
    });
    const detailEmpty = aside.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text: "Select a sound to see its details.",
    });
    const detail = aside.createDiv();

    this.els = {
      search,
      modes,
      tags,
      status,
      empty,
      tree,
      detailEmpty,
      detail,
    };
    this.soundDetail = new SoundDetail(
      detail,
      this.plugin,
      this.player,
      (file) => this.renamePanel?.open(file),
    );
    this.addChild(this.soundDetail);
    this.renamePanel = new RenameSound(renameHost, this.plugin, this.player, {
      renamed: (from, to) => {
        this.pending = { from, to };
        // The user may have picked another sound while the rename ran.
        if (this.selected === from) this.selected = to;
        this.refresh();
      },
      closed: (path) => this.focusRow(path),
    });
    this.addChild(this.renamePanel);

    this.registerDomEvent(search, "input", () => {
      this.query = search.value;
      this.renderTree();
    });
    this.registerDomEvent(tags, "change", (event: Event) => {
      const input = event.target as HTMLInputElement | null;
      const id = input?.dataset.tagId;
      if (!input || !id) return;
      this.tagIds = input.checked
        ? [...this.tagIds.filter((tagId) => tagId !== id), id]
        : this.tagIds.filter((tagId) => tagId !== id);
      this.renderTree();
    });
    this.registerDomEvent(tree, "click", (event: MouseEvent) => {
      const row = rowOf(event.target);
      const rowPath = row?.dataset.path;
      if (!row || rowPath === undefined) return;
      if (row.dataset.kind === "folder") this.toggleFolder(rowPath);
      else row.focus();
    });
    // Any other place the user goes to ends a focus that was waiting for a row.
    this.registerDomEvent(root, "focusin", () => {
      if (!this.rendering) this.focusOnList = undefined;
    });
    this.registerDomEvent(tree, "focusin", (event: FocusEvent) => {
      const rowPath = rowOf(event.target)?.dataset.path;
      if (this.rendering) return;
      this.focusOnList = undefined;
      if (rowPath !== undefined) this.onRowFocused(rowPath);
    });
    this.registerDomEvent(tree, "keydown", (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      const rowPath = rowOf(event.target)?.dataset.path;
      if (event.key === "F2") {
        const file =
          rowPath === undefined ? undefined : this.known.get(rowPath);
        if (file) {
          event.preventDefault();
          this.renamePanel?.open(file);
        }
        return;
      }
      const key = event.key === " " ? "Enter" : event.key;
      const action = navigate(
        this.shown.rows.map((row) => ({
          path: row.path,
          kind: row.kind,
          parent: row.parent,
          open: row.open,
        })),
        rowPath,
        key,
      );
      if (NAV_KEYS.has(key)) event.preventDefault();
      if (!action) return;
      this.apply(action);
    });

    this.refresh();
  }

  /** Redraws from the plugin: the library, the favourites or the tags changed. */
  refresh(): void {
    if (!this.els) return;
    this.known = new Map(
      treeFiles(buildTree(this.plugin.library, "asc")).map((file) => [
        file.path,
        file,
      ]),
    );
    if (this.pending && this.known.has(this.pending.to))
      this.pending = undefined;
    this.renderTagFilter();
    this.renderTree();
    this.renderDetail();
    if (this.focusOnList !== undefined && this.known.has(this.focusOnList)) {
      this.focusOnList = undefined;
    }
  }

  /** Puts the focus on a row now, or as soon as the library lists it. */
  private focusRow(path: string): void {
    const row = this.rowElement(path);
    if (row) {
      this.focusOnList = undefined;
      row.focus();
    } else {
      this.focusOnList = path;
    }
  }

  /** Sets the mode from saved state, without telling the view. */
  setMode(mode: LibraryMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.els) this.renderTree();
  }

  private chooseMode(mode: LibraryMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.onModeChange(mode);
    this.renderTree();
  }

  /** A search or a tag filter opens every folder itself: opening or closing is moot. */
  private filtering(): boolean {
    return this.query.trim() !== "" || this.tagIds.length > 0;
  }

  private toggleFolder(path: string): void {
    if (this.filtering()) return;
    if (this.open.has(path)) this.open.delete(path);
    else this.open.add(path);
    this.renderTree(path);
  }

  private apply(action: NavAction): void {
    if (action.type === "focus") {
      this.rowElement(action.path)?.focus();
    } else if (this.filtering()) {
      return;
    } else if (action.type === "open") {
      this.open.add(action.path);
      this.renderTree(action.path);
    } else if (action.type === "close") {
      this.open.delete(action.path);
      this.renderTree(action.path);
    } else {
      this.toggleFolder(action.path);
    }
  }

  private rowElement(path: string): HTMLElement | undefined {
    const tree = this.els?.tree;
    if (!tree) return undefined;
    return Array.from(tree.children).find(
      (child): child is HTMLElement =>
        (child as HTMLElement).dataset.path === path,
    );
  }

  /** One row is the Tab stop; a sound that gets the focus is selected. */
  private onRowFocused(path: string): void {
    const tree = this.els?.tree;
    if (!tree) return;
    for (const child of Array.from(tree.children)) {
      const row = child as HTMLElement;
      row.setAttr("tabindex", row.dataset.path === path ? "0" : "-1");
    }
    if (this.known.has(path)) this.select(path);
  }

  private select(path: string): void {
    if (this.selected === path) return;
    this.selected = path;
    const tree = this.els?.tree;
    if (tree) {
      for (const child of Array.from(tree.children)) {
        const row = child as HTMLElement;
        if (row.dataset.kind !== "file") continue;
        row.setAttr("aria-selected", String(row.dataset.path === path));
      }
    }
    this.renderDetail();
  }

  private renderTagFilter(): void {
    const els = this.els;
    if (!els) return;
    const tags = this.plugin.getSoundTags();
    const signature = tags.map((tag) => `${tag.id}:${tag.name}`).join("|");
    this.tagIds = this.tagIds.filter((id) => tags.some((tag) => tag.id === id));
    els.tags.hidden = tags.length === 0;
    if (signature === this.tagSignature) return;
    this.tagSignature = signature;
    for (const child of Array.from(els.tags.children)) {
      if (child.tagName !== "LEGEND") child.remove();
    }
    for (const tag of tags) {
      const label = els.tags.createEl("label", { cls: "bsb-pg-lib-tag" });
      const box = label.createEl("input", {
        type: "checkbox",
        attr: { "data-tag-id": tag.id },
      });
      box.checked = this.tagIds.includes(tag.id);
      label.createSpan({ text: tag.name });
    }
  }

  private renderTree(focusPath?: string): void {
    const els = this.els;
    if (!els) return;
    const { tree } = els;
    const focused = rowOf(tree.doc.activeElement)?.dataset.path;
    const hadFocus = tree.contains(tree.doc.activeElement);
    const collections = this.plugin.getCollections();
    const tags = this.plugin.getSoundTags();
    this.shown = libraryView({
      source: this.plugin.library,
      mode: this.mode,
      query: this.query,
      tagIds: this.tagIds,
      order: "asc",
      favorites: collections.favorites,
      recents: collections.recents,
      openFolders: this.open,
      tagIdsOf: (path) => this.plugin.getTagIdsForPath(path),
      tagTextOf: (path) =>
        this.plugin
          .getTagIdsForPath(path)
          .map((id) => tags.find((tag) => tag.id === id)?.name ?? "")
          .join(" "),
    });
    const { rows } = this.shown;
    const stop = focusTarget(
      rows.map((row) => ({
        path: row.path,
        kind: row.kind,
        parent: row.parent,
        open: row.open,
      })),
      focusPath ?? this.selected,
    );

    for (const [mode, button] of els.modes) {
      button.setAttr("aria-pressed", String(mode === this.mode));
    }
    tree.empty();
    for (const row of rows) {
      const attr: Record<string, string> = {
        role: "treeitem",
        "aria-level": String(row.depth + 1),
        tabindex: row.path === stop ? "0" : "-1",
        "data-path": row.path,
        "data-kind": row.kind,
      };
      if (row.kind === "folder") attr["aria-expanded"] = String(row.open);
      else attr["aria-selected"] = String(row.path === this.selected);
      tree.createDiv({ cls: "bsb-pg-lib-row", text: row.name, attr });
    }
    if (hadFocus || focusPath !== undefined) {
      const kept =
        focusPath ??
        (focused !== undefined && rows.some((row) => row.path === focused)
          ? focused
          : stop);
      const target = kept === undefined ? undefined : this.rowElement(kept);
      if (target) {
        // Putting the focus back is not a choice of the user: keep the selection.
        this.rendering = true;
        target.focus();
        this.rendering = false;
        for (const child of Array.from(tree.children)) {
          child.setAttr("tabindex", child === target ? "0" : "-1");
        }
      }
    }
    if (this.focusOnList !== undefined) {
      const target = this.rowElement(this.focusOnList);
      if (target) {
        this.focusOnList = undefined;
        target.focus();
      }
    }
    this.renderStatus();
  }

  private renderStatus(): void {
    const els = this.els;
    if (!els) return;
    const { rows, total, capped, soundCount } = this.shown;
    els.tree.hidden = rows.length === 0;
    els.empty.hidden = rows.length > 0;
    if (rows.length === 0) {
      const message = this.emptyMessage();
      els.empty.setText(message);
      els.empty.setAttr("aria-hidden", "true");
      els.status.setText(message);
      return;
    }
    els.empty.removeAttribute("aria-hidden");
    const sounds = `${soundCount} ${soundCount === 1 ? "sound" : "sounds"}`;
    els.status.setText(
      capped
        ? `${sounds}. Showing the first ${MAX_ROWS} of ${total} rows: narrow the search to see the others.`
        : sounds,
    );
  }

  private emptyMessage(): string {
    if (this.known.size === 0) {
      return this.plugin.settings.soundLibraryLocation === "external"
        ? "No sound found. The external sound folder cannot be read or holds no sound: check its path in the plugin settings."
        : "No sound found. Check the sound folder in the plugin settings.";
    }
    if (this.query.trim() !== "" || this.tagIds.length > 0) {
      return "No sound matches. Clear the search or the tags.";
    }
    if (this.mode === "favorites") {
      return "No favorites yet. Select a sound and use the Favorite button.";
    }
    return "Nothing played recently. The sounds you start from the sidebar appear here.";
  }

  private renderDetail(): void {
    const els = this.els;
    if (!els) return;
    const file =
      this.selected === undefined ? undefined : this.known.get(this.selected);
    if (!file && !(this.pending && this.selected === this.pending.to)) {
      this.selected = undefined;
    }
    els.detail.hidden = !file;
    els.detailEmpty.hidden = !!file;
    this.soundDetail?.show(file);
  }
}
