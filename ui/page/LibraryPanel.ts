import { Component, setIcon } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import {
  isActive,
  isListening,
  type PlaybackState,
} from "../../util/isolatedPlayback";
import { buildTree, treeFiles, type TreeFile } from "../../util/libraryTree";
import {
  libraryView,
  LIBRARY_MODES,
  MAX_ROWS,
  type LibraryMode,
  type LibraryView,
} from "../../util/libraryView";
import {
  describeRowTags,
  joinTagNames,
  moreLabel,
  rowTagPills,
  tagFilterSummary,
} from "../../util/tagPills";
import {
  foldTags,
  tagLineage,
  tagNamesOf,
  tagPath,
  withAncestorIds,
} from "../../util/soundTags";
import { focusTarget, navigate, type NavAction } from "../../util/treeNav";
import { addIcon, addIconLabel, swapIcon } from "./icons";
import type IsolatedPlayer from "./IsolatedPlayer";
import RenameSound from "./RenameSound";
import SoundDetail from "./SoundDetail";
import { tr, trn } from "../../i18n";
import { createTwisty } from "../tagTwisty";

const MODE_LABELS: Record<LibraryMode, string> = {
  get all() {
    return tr("library.allSounds");
  },
  get favorites() {
    return tr("library.favorites");
  },
  get recent() {
    return tr("library.recent");
  },
};

const MODE_ICONS: Record<LibraryMode, string> = {
  all: "layout-list",
  favorites: "star",
  recent: "history",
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

let nextPanel = 0;

interface PanelElements {
  now: HTMLElement;
  nowStatus: HTMLElement;
  nowError: HTMLElement;
  nowStop: HTMLButtonElement;
  nowIcon: HTMLElement;
  nowLabel: HTMLElement;
  search: HTMLInputElement;
  modes: Map<LibraryMode, HTMLButtonElement>;
  tags: HTMLElement;
  tagsLabel: HTMLElement;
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
  private tagSignature: string | undefined;
  /** The tag branches the user opened or closed. */
  private readonly unfolded = new Map<string, boolean>();
  private rendering = false;
  private soundDetail: SoundDetail | undefined;
  private renamePanel: RenameSound | undefined;
  /** A renamed sound: kept selected until the library lists it under its new path. */
  private pending: { from: string; to: string } | undefined;
  /** A row that gets the focus as soon as the library lists it. */
  private focusOnList: string | undefined;
  /** The row that shows the playing mark: only this one and the next are touched. */
  private playingPath: string | undefined;
  private readonly id = `bsb-pg-lib-${nextPanel++}`;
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
        placeholder: tr("library.searchPlaceholder"),
        "aria-label": tr("library.searchLabel"),
      },
    });
    const modeGroup = controls.createDiv({
      cls: "bsb-pg-lib-modes",
      attr: { role: "group", "aria-label": tr("library.show") },
    });
    const modes = new Map<LibraryMode, HTMLButtonElement>();
    for (const mode of LIBRARY_MODES) {
      const button = modeGroup.createEl("button", {
        cls: "bsb-pg-lib-mode",
        attr: { type: "button" },
      });
      addIconLabel(button, MODE_ICONS[mode], MODE_LABELS[mode]);
      modes.set(mode, button);
      this.registerDomEvent(button, "click", () => this.chooseMode(mode));
    }
    // The tag filter is folded: its title tells how many tags narrow the tree.
    const tagsBox = root.createEl("details", { cls: "bsb-pg-lib-tags" });
    const tagsLabel = addIconLabel(
      tagsBox.createEl("summary"),
      "tag",
      tagFilterSummary(0, 0),
    ).label;
    const tags = tagsBox.createDiv({
      cls: "bsb-pg-lib-tagsbody",
      attr: { role: "group", "aria-label": tr("library.filterTags") },
    });

    // The sound that plays, with its Stop button, whatever the tree shows.
    const now = root.createDiv({ cls: "bsb-pg-lib-now" });
    const nowStatus = now.createDiv({
      cls: "bsb-pg-lib-nowstatus",
      attr: { role: "status" },
    });
    const nowError = now.createDiv({
      cls: "bsb-pg-lib-nowerror",
      attr: { role: "alert" },
    });
    const nowStop = now.createEl("button", {
      cls: "bsb-pg-lib-nowstop",
      attr: { type: "button" },
    });
    nowStop.hidden = true;
    const nowIcon = nowStop.createSpan({ cls: "bsb-pg-lib-nowicon" });
    const nowLabel = nowStop.createSpan({ text: tr("common.stop") });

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
      attr: { role: "tree", "aria-label": tr("library.sounds") },
    });

    const aside = body.createDiv({
      cls: "bsb-pg-lib-detail",
      attr: { role: "region", "aria-label": tr("library.details") },
    });
    const detailEmpty = aside.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text: tr("library.selectHint"),
    });
    const detail = aside.createDiv();

    this.els = {
      now,
      nowStatus,
      nowError,
      nowStop,
      nowIcon,
      nowLabel,
      search,
      modes,
      tags,
      tagsLabel,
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
      // The branch of a tag that is unchecked stays open under the pointer.
      for (const tag of tagLineage(this.plugin.getSoundTags(), id).slice(0, -1))
        this.unfolded.set(tag.id, true);
      this.tagIds = input.checked
        ? [...this.tagIds.filter((tagId) => tagId !== id), id]
        : this.tagIds.filter((tagId) => tagId !== id);
      this.renderTagSummary();
      this.renderTree();
    });
    this.registerDomEvent(tree, "click", (event: MouseEvent) => {
      const row = rowOf(event.target);
      const rowPath = row?.dataset.path;
      if (!row || rowPath === undefined) return;
      const button = (event.target as HTMLElement | null)?.closest(
        ".bsb-pg-lib-rowplay",
      );
      if (button) {
        // The button starts or stops the preview. The focus goes to the row, as for
        // a click on the row: the button is no Tab stop and never keeps the focus.
        this.togglePreview(rowPath);
        row.focus();
        return;
      }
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
    this.registerDomEvent(nowStop, "click", () => this.player.stop());
    // Escape ends a preview that plays, from anywhere in the panel. It is taken
    // only then: with nothing playing it stays with the menus and modals of Obsidian.
    this.registerDomEvent(root, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!isActive(this.player.getState())) return;
      event.preventDefault();
      this.player.stop();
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
      if (event.key === " ") {
        // Space does nothing here (it stays free), but it must not scroll the list.
        event.preventDefault();
        return;
      }
      const key = event.key;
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
      // A held Enter must not start and stop the preview again and again.
      if (action.type === "preview" && event.repeat) return;
      this.apply(action);
    });

    // The rows follow the player without a redraw: the focus stays where it is.
    this.register(
      this.player.onChange((state) => {
        this.syncPlayback(state);
        this.renderNow(state);
      }),
    );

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
    this.renderNow(this.player.getState());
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

  /** Starts the preview of a sound, or stops it when it already plays. */
  private togglePreview(path: string): void {
    if (!this.known.has(path)) return;
    if (isListening(this.player.getState(), path)) this.player.stop();
    else this.player.start(path);
  }

  /** Gives a file row its playing mark and the icon of its button. */
  private markRow(row: HTMLElement, playing: boolean): void {
    row.toggleClass("is-playing", playing);
    const button = row.querySelector<HTMLElement>(".bsb-pg-lib-rowplay");
    if (!button) return;
    const icon = playing ? "square" : "play";
    if (button.dataset.icon !== icon) {
      button.dataset.icon = icon;
      setIcon(button, icon);
    }
    const name = row.dataset.name ?? row.dataset.path ?? "";
    button.setAttr(
      "aria-label",
      `${playing ? tr("common.stop") : tr("common.listenToShort")} ${name}`,
    );
  }

  /** Moves the playing mark from the row that had it to the row that has it now. */
  private syncPlayback(state: PlaybackState): void {
    const next = isActive(state) ? state.path : undefined;
    if (next === this.playingPath) return;
    const previous = this.playingPath;
    this.playingPath = next;
    if (previous !== undefined) {
      const row = this.rowElement(previous);
      if (row) this.markRow(row, false);
    }
    if (next !== undefined) {
      const row = this.rowElement(next);
      if (row) this.markRow(row, true);
    }
  }

  private soundName(path: string): string {
    return this.known.get(path)?.name ?? path.slice(path.lastIndexOf("/") + 1);
  }

  /** The band above the tree: what plays, or what failed, and the way to end it. */
  private renderNow(state: PlaybackState): void {
    const els = this.els;
    if (!els) return;
    let status = "";
    let error = "";
    if (isActive(state)) {
      const name = this.soundName(state.path);
      status =
        state.status === "loading"
          ? tr("library.nowLoading", { name })
          : tr("library.nowPlaying", { name });
    } else if (state.status === "error") {
      error = tr("library.nowError", {
        name: this.soundName(state.path),
        message: state.message,
      });
    }
    // A screen reader announces a live region each time its text is set.
    if (els.nowStatus.getText() !== status) els.nowStatus.setText(status);
    if (els.nowError.getText() !== error) els.nowError.setText(error);
    els.now.toggleClass("is-active", state.status !== "idle");
    els.nowStop.hidden = state.status === "idle";
    const label =
      state.status === "error" ? tr("common.dismiss") : tr("common.stop");
    if (els.nowLabel.getText() !== label) els.nowLabel.setText(label);
    const icon = state.status === "error" ? "x" : "square";
    if (els.nowIcon.dataset.icon !== icon) {
      els.nowIcon.dataset.icon = icon;
      setIcon(els.nowIcon, icon);
    }
  }
  private apply(action: NavAction): void {
    if (action.type === "focus") {
      this.rowElement(action.path)?.focus();
    } else if (action.type === "preview") {
      this.togglePreview(action.path);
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
    const signature = tags
      .map((tag) => `${tag.id}:${tag.name}:${tag.parentId ?? ""}`)
      .concat([...this.unfolded].map(([id, open]) => `${id}=${open}`))
      .join("|");
    this.tagIds = this.tagIds.filter((id) => tags.some((tag) => tag.id === id));
    this.renderTagSummary();
    if (signature === this.tagSignature) return;
    this.tagSignature = signature;
    // A redraw keeps the keyboard on the box or the branch button that had it.
    const active = els.tags.doc.activeElement;
    const held = ["data-tag-id", "data-fold-id"]
      .map((name) => ({ name, id: active?.getAttribute(name) }))
      .find((entry) => entry.id && els.tags.contains(active));
    els.tags.empty();
    // The filter stays on screen without a tag: it says where tags come from.
    if (tags.length === 0) {
      els.tags.createEl("p", {
        cls: "bsb-pg-lib-hint",
        text: tr("library.noTagsYet"),
      });
    }
    const tree = tags.some((tag) => tag.parentId);
    els.tags.toggleClass("bsb-tag-tree", tree);
    for (const row of foldTags(tags, this.unfolded, this.tagIds)) {
      const { tag, depth } = row;
      let host: HTMLElement = els.tags;
      if (tree) {
        host = els.tags.createDiv({ cls: "bsb-tag-branch" });
        host.setAttr("data-depth", String(depth));
        const twisty = createTwisty(host, row, tag.name, () => {
          this.unfolded.set(tag.id, !row.open);
          this.renderTagFilter();
        });
        twisty.setAttribute("data-fold-id", tag.id);
      }
      const label = host.createEl("label", { cls: "bsb-pg-lib-tag" });
      label.setAttr("title", tagPath(tags, tag.id));
      const box = label.createEl("input", {
        type: "checkbox",
        attr: { "data-tag-id": tag.id },
      });
      box.checked = this.tagIds.includes(tag.id);
      // The indent is only visual: a screen reader hears the path instead.
      if (depth > 0) box.setAttr("aria-label", tagPath(tags, tag.id));
      label.createSpan({ text: tag.name });
    }
    if (held?.id) {
      els.tags
        .querySelector<HTMLElement>(`[${held.name}="${CSS.escape(held.id)}"]`)
        ?.focus();
    }
  }

  private renderTagSummary(): void {
    const text = tagFilterSummary(
      this.tagIds.length,
      this.plugin.getSoundTags().length,
    );
    if (this.els && this.els.tagsLabel.getText() !== text)
      this.els.tagsLabel.setText(text);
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
      tagIdsOf: (path) =>
        withAncestorIds(tags, this.plugin.getTagIdsForPath(path)),
      tagTextOf: (path) => tagNamesOf(this.plugin.getTagIdsForPath(path), tags),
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
    this.playingPath = undefined;
    const playingNow = this.player.getState();
    for (const [index, row] of rows.entries()) {
      const nameId = `${this.id}-name-${index}`;
      const pills =
        row.kind === "file"
          ? rowTagPills(tags, this.plugin.getTagIdsForPath(row.path))
          : undefined;
      const hasTags = pills !== undefined && pills.all.length > 0;
      const tagsId = `${this.id}-tags-${index}`;
      const attr: Record<string, string> = {
        role: "treeitem",
        "aria-level": String(row.depth + 1),
        tabindex: row.path === stop ? "0" : "-1",
        "data-path": row.path,
        "data-kind": row.kind,
      };
      if (row.kind === "folder") attr["aria-expanded"] = String(row.open);
      else {
        attr["aria-selected"] = String(row.path === this.selected);
        // The play button sits inside the row: the name of the row is the name span alone.
        attr["aria-labelledby"] = nameId;
        attr["data-name"] = row.name;
        // The pills are for the eye; a screen reader hears the same tags as a description.
        if (hasTags) attr["aria-describedby"] = tagsId;
      }
      const item = tree.createDiv({ cls: "bsb-pg-lib-row", attr });
      const chevron = item.createSpan({
        cls: "bsb-pg-lib-rowchevron",
        attr: { "aria-hidden": "true" },
      });
      if (row.kind === "folder")
        swapIcon(chevron, row.open ? "chevron-down" : "chevron-right");
      addIcon(
        item,
        row.kind === "folder" ? (row.open ? "folder-open" : "folder") : "music",
      ).addClass("bsb-pg-lib-rowkind");
      item.createSpan({
        cls: "bsb-pg-lib-rowname",
        text: row.name,
        attr: { id: nameId },
      });
      if (pills && hasTags) {
        item.createSpan({
          cls: "bsb-pg-sronly",
          text: describeRowTags(pills.all),
          attr: { id: tagsId },
        });
        const box = item.createSpan({
          cls: "bsb-pg-lib-rowtags",
          attr: { "aria-hidden": "true" },
        });
        for (const name of pills.shown) {
          box.createSpan({ cls: "bsb-pg-lib-rowtag", text: name });
        }
        if (pills.hidden > 0) {
          box.createSpan({
            cls: ["bsb-pg-lib-rowtag", "is-more"],
            text: moreLabel(pills.hidden),
            attr: { title: joinTagNames(pills.all) },
          });
        }
      }
      if (row.kind === "file") {
        item.createEl("button", {
          cls: "bsb-pg-lib-rowplay",
          attr: { type: "button", tabindex: "-1" },
        });
        const playing = isListening(playingNow, row.path);
        if (playing) this.playingPath = row.path;
        this.markRow(item, playing);
      }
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
    const sounds = trn("count.sound", soundCount);
    els.status.setText(
      capped ? tr("library.capped", { sounds, max: MAX_ROWS, total }) : sounds,
    );
  }

  private emptyMessage(): string {
    if (this.known.size === 0) {
      return this.plugin.settings.soundLibraryLocation === "external"
        ? tr("library.emptyExternal")
        : tr("library.emptyVault");
    }
    if (this.query.trim() !== "" || this.tagIds.length > 0) {
      return tr("library.noMatch");
    }
    if (this.mode === "favorites") {
      return tr("library.noFavorites");
    }
    return tr("library.noRecent");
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
