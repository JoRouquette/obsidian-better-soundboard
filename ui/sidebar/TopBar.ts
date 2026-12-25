import { Platform, setIcon } from "obsidian";
import type { PauseAction } from "../../util/globalControls";
import type { SortOrder } from "../../util/libraryTree";

import { SORT_ASC_ICON, SORT_DESC_ICON } from "../../util/iconSvg";
import { tr } from "../../i18n";
import { addVolumeReadout } from "./volumeReadout";
import {
  SIDEBAR_TABS,
  sidebarTabAfterKey,
  splitMixRows,
  type SidebarTab,
} from "../../util/sidebarTabs";
import { TAG_TYPES } from "../../util/soundTags";

export interface TopBarHandlers {
  onStopAll(): void;
  onTogglePause(): void;
  onToggleDuck(): void;
  onToggleLock(): void;
  onMasterChange(volume: number): void;
  onQueryChange(query: string): void;
  onToggleSort(): void;
  /** The button that opens the setup page, on the desktop only. */
  onOpenPage(): void;
  /** A slider of the Mix band: the volume of a band (the id of a default band is its type). */
  onMixVolume(bandId: string, volume: number): void;
  onMixToggle(open: boolean): void;
  onSelectTab(tab: SidebarTab): void;
  /** The dice of a row: plays at random one of the sounds of that band or sort tag. */
  onMixRandom(kind: MixKind, id: string): void;
}

export type MixKind = "band" | "tag";

/** A row of the Mix band: a band has a volume, a sort tag only finds sounds. */
export interface MixRow {
  kind: MixKind;
  id: string;
  name: string;
  /** Tooltip of the name. */
  title: string;
  /** Present for a band only. */
  volume?: number;
}

export interface TopBarInit {
  master: number;
  pause: PauseAction;
  duck: boolean;
  locked: boolean;
  query: string;
  order: SortOrder;
  mixOpen: boolean;
  mix: readonly MixRow[];
  tab: SidebarTab;
}

function tabName(tab: SidebarTab): string {
  switch (tab) {
    case "folders":
      return tr("top.folders");
    case "favorites":
      return tr("library.favorites");
    case "scenes":
      return tr("scenes.title");
    case "recents":
      return tr("library.recent");
  }
}

/** Top of the sidebar: global controls, mix, tabs and search. */
export class TopBar {
  private readonly sortBtn: HTMLButtonElement;
  private readonly stopAllBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly lockBtn: HTMLButtonElement;
  private readonly duckBtn: HTMLButtonElement;
  private readonly mainMixEl: HTMLElement;
  private readonly mixEl: HTMLDetailsElement;
  private readonly mixBody: HTMLElement;
  private readonly tabButtons = new Map<SidebarTab, HTMLButtonElement>();
  private searchEl: HTMLInputElement | null = null;

  constructor(
    host: HTMLElement,
    private readonly handlers: TopBarHandlers,
    init: TopBarInit,
  ) {
    const bar = host.createDiv({ cls: "bsb-sb-top" });

    const toolbar = bar.createDiv({ cls: "bsb-sb-toolbar" });
    const iconButton = (cls: string) =>
      toolbar.createEl("button", {
        cls: `bsb-sb-icon-btn ${cls}`,
        attr: { type: "button" },
      });

    this.stopAllBtn = iconButton("bsb-sb-stop-all");
    this.stopAllBtn.setAttr("aria-label", tr("top.stopAll"));
    this.stopAllBtn.setAttr("title", tr("top.stopAll"));
    setIcon(this.stopAllBtn, "square");
    this.stopAllBtn.onclick = () => handlers.onStopAll();

    this.pauseBtn = iconButton("bsb-sb-pause");
    this.pauseBtn.onclick = () => handlers.onTogglePause();

    this.duckBtn = iconButton("bsb-sb-duck");
    this.duckBtn.onclick = () => handlers.onToggleDuck();

    this.lockBtn = iconButton("bsb-sb-lock");
    this.lockBtn.onclick = () => handlers.onToggleLock();

    toolbar.createSpan({ cls: "bsb-sb-spacer" });

    this.sortBtn = iconButton("bsb-sb-sort");
    this.sortBtn.onclick = () => handlers.onToggleSort();
    this.setOrder(init.order);

    // The setup page needs room and a mouse or a keyboard: it does not exist on mobile.
    if (Platform.isDesktop) {
      const pageBtn = iconButton("bsb-sb-page");
      pageBtn.setAttr("aria-label", tr("top.openSetup"));
      pageBtn.setAttr("title", tr("top.openSetup"));
      setIcon(pageBtn, "sliders-horizontal");
      pageBtn.onclick = () => handlers.onOpenPage();
    }

    // The mix alone scrolls on a short panel; the toolbar, the tabs and the search stay put.
    const mixer = bar.createDiv({ cls: "bsb-sb-mixer" });
    // Master and the default bands stay in view.
    const master = mixer.createDiv({ cls: "bsb-sb-mix-row" });
    master.createSpan({ cls: "bsb-sb-label", text: tr("top.master") });
    const slider = master.createEl("input", {
      type: "range",
      cls: "bsb-sb-slider",
    });
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.01";
    slider.value = String(init.master);
    slider.setAttr("aria-label", tr("top.master"));
    slider.oninput = () => handlers.onMasterChange(Number(slider.value));
    addVolumeReadout(slider);
    // Keeps the value of Master in line with those of the bands, which have a dice.
    master.createSpan({ cls: "bsb-sb-dice-space", attr: { "aria-hidden": "true" } });

    this.mainMixEl = mixer.createDiv({ cls: "bsb-sb-mix-main" });

    // The bands of the user and the sort tags, folded by default.
    this.mixEl = mixer.createEl("details", { cls: "bsb-sb-mix" });
    this.mixEl.open = init.mixOpen;
    this.mixEl.createEl("summary", { cls: "bsb-sb-mix-title", text: tr("top.more") });
    this.mixBody = this.mixEl.createDiv({ cls: "bsb-sb-mix-body" });
    this.mixEl.addEventListener("toggle", () =>
      handlers.onMixToggle(this.mixEl.open),
    );
    this.setMix(init.mix);

    this.setPauseAction(init.pause);
    this.setDuck(init.duck);
    this.setLocked(init.locked);

    const tabs = bar.createDiv({
      cls: "bsb-sb-tabs",
      attr: { role: "tablist", "aria-label": tr("top.view") },
    });
    for (const tab of SIDEBAR_TABS) {
      const button = tabs.createEl("button", {
        cls: "bsb-sb-tab",
        text: tabName(tab),
        attr: { type: "button", role: "tab" },
      });
      button.onclick = () => handlers.onSelectTab(tab);
      button.addEventListener("keydown", (event) => {
        const next = sidebarTabAfterKey(tab, event.key);
        if (!next) return;
        event.preventDefault();
        handlers.onSelectTab(next);
        this.tabButtons.get(next)?.focus();
      });
      this.tabButtons.set(tab, button);
    }
    this.setTab(init.tab);

    const search = bar.createEl("input", {
      cls: "bsb-sb-search",
      type: "search",
      attr: {
        placeholder: tr("top.searchLabel"),
        "aria-label": tr("common.search"),
      },
    });
    search.value = init.query;
    this.searchEl = search;
    search.oninput = () => handlers.onQueryChange(search.value);
  }

  /** Marks the tab shown; only that one is in the tab order of the keyboard. */
  setTab(selected: SidebarTab): void {
    for (const [tab, button] of this.tabButtons) {
      const on = tab === selected;
      button.toggleClass("is-active", on);
      button.setAttr("aria-selected", String(on));
      button.tabIndex = on ? 0 : -1;
    }
  }

  /** Empties the search box; the view holds the query and resets it itself. */
  clearSearch(): void {
    if (this.searchEl) this.searchEl.value = "";
  }

  /** Opens or folds the Mix band, for a layout restored after the bar was built. */
  setMixOpen(open: boolean): void {
    this.mixEl.open = open;
  }

  /** Rebuilds the rows of the mix: a slider and a dice per band, a dice per sort tag. */
  setMix(rows: readonly MixRow[]): void {
    const { main, more } = splitMixRows(rows, TAG_TYPES);
    this.mainMixEl.empty();
    for (const row of main) this.renderMixRow(this.mainMixEl, row);
    this.mixBody.empty();
    this.mixEl.toggleClass("is-empty", more.length === 0);
    for (const row of more) this.renderMixRow(this.mixBody, row);
  }

  private renderMixRow(host: HTMLElement, row: MixRow): void {
    // A div, not a label: a tag row has no slider, and a click on its name must not press the dice.
    const line = host.createDiv({
      cls: row.kind === "tag" ? "bsb-sb-mix-row is-tag" : "bsb-sb-mix-row",
      attr: { role: "group", "aria-label": row.name },
    });
    line.createSpan({
      cls: "bsb-sb-label",
      text: row.name,
      attr: { title: row.title },
    });
    if (row.volume !== undefined) {
      const slider = line.createEl("input", {
        type: "range",
        cls: "bsb-sb-slider",
      });
      slider.min = "0";
      slider.max = "1";
      slider.step = "0.01";
      slider.value = String(row.volume);
      slider.setAttr("aria-label", tr("bands.volumeOf", { name: row.name }));
      slider.oninput = () =>
        this.handlers.onMixVolume(row.id, Number(slider.value));
      addVolumeReadout(slider);
    } else {
      line.createSpan({
        cls: "bsb-sb-slider",
        attr: { "aria-hidden": "true" },
      });
    }
    const dice = line.createEl("button", {
      cls: "bsb-sb-icon-btn bsb-sb-dice",
      attr: {
        type: "button",
        "aria-label": tr("top.random", { name: row.name }),
      },
    });
    setIcon(dice, "dices");
    dice.onclick = (event) => {
      event.preventDefault();
      this.handlers.onMixRandom(row.kind, row.id);
    };
  }

  /** The pause button shows what the next click does; without sound it is off. */
  setPauseAction(action: PauseAction): void {
    const label = action === "resume" ? tr("top.resumeAll") : tr("top.pauseAll");
    this.pauseBtn.empty();
    setIcon(this.pauseBtn, action === "resume" ? "play" : "pause");
    this.pauseBtn.setAttr("aria-label", label);
    this.pauseBtn.setAttr(
      "title",
      action === "pause" ? tr("top.pauseAllHint") : label,
    );
    this.pauseBtn.disabled = action === "none";
  }

  setDuck(on: boolean): void {
    this.duckBtn.empty();
    setIcon(this.duckBtn, on ? "volume-1" : "volume-2");
    this.duckBtn.toggleClass("is-active", on);
    this.duckBtn.setAttr("aria-pressed", String(on));
    const label = on
      ? tr("top.duckOn")
      : tr("top.duckOff");
    this.duckBtn.setAttr("aria-label", label);
    this.duckBtn.setAttr("title", label);
  }

  setLocked(locked: boolean): void {
    this.lockBtn.empty();
    setIcon(this.lockBtn, locked ? "lock" : "unlock");
    this.lockBtn.toggleClass("is-active", locked);
    this.lockBtn.setAttr("aria-pressed", String(locked));
    const label = locked
      ? tr("top.locked")
      : tr("top.lock");
    this.lockBtn.setAttr("aria-label", label);
    this.lockBtn.setAttr("title", label);
    this.stopAllBtn.disabled = locked;
  }

  setOrder(order: SortOrder): void {
    this.sortBtn.empty();
    setIcon(this.sortBtn, order === "asc" ? SORT_ASC_ICON : SORT_DESC_ICON);
    const label =
      order === "asc" ? tr("top.sortAsc") : tr("top.sortDesc");
    this.sortBtn.setAttr("aria-label", label);
    this.sortBtn.setAttr("title", label);
  }
}
