import { Platform, setIcon } from "obsidian";
import type { PauseAction } from "../../util/globalControls";
import type { SortOrder } from "../../util/libraryTree";

import { SORT_ASC_ICON, SORT_DESC_ICON } from "../../util/iconSvg";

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
}

/** Top of the sidebar: global controls, master volume, view control, search and sort. */
export class TopBar {
  private readonly sortBtn: HTMLButtonElement;
  private readonly stopAllBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly lockBtn: HTMLButtonElement;
  private readonly duckBtn: HTMLButtonElement;
  private readonly mixEl: HTMLDetailsElement;
  private readonly mixBody: HTMLElement;

  constructor(
    host: HTMLElement,
    private readonly handlers: TopBarHandlers,
    init: TopBarInit,
  ) {
    const bar = host.createDiv({ cls: "bsb-sb-top" });

    const row = bar.createDiv({ cls: "bsb-sb-top-row" });

    const stopAll = row.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-stop-all",
      text: "Stop all",
      attr: { type: "button" },
    });
    stopAll.onclick = () => handlers.onStopAll();
    this.stopAllBtn = stopAll;

    this.pauseBtn = row.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-pause",
      attr: { type: "button" },
    });
    this.pauseBtn.onclick = () => handlers.onTogglePause();

    this.lockBtn = row.createEl("button", {
      cls: "bsb-sb-icon-btn bsb-sb-lock",
      attr: { type: "button" },
    });
    this.lockBtn.onclick = () => handlers.onToggleLock();

    const volumeRow = bar.createDiv({ cls: "bsb-sb-top-row" });
    const master = volumeRow.createEl("label", { cls: "bsb-sb-master" });
    master.createSpan({ cls: "bsb-sb-label", text: "Master" });
    const slider = master.createEl("input", {
      type: "range",
      cls: "bsb-sb-slider",
    });
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.01";
    slider.value = String(init.master);
    slider.oninput = () => handlers.onMasterChange(Number(slider.value));

    this.duckBtn = volumeRow.createEl("button", {
      cls: "bsb-sb-icon-btn bsb-sb-duck",
      attr: { type: "button" },
    });
    this.duckBtn.onclick = () => handlers.onToggleDuck();

    // Mix band: one volume per band and a dice per sort tag, folded by default.
    this.mixEl = bar.createEl("details", { cls: "bsb-sb-mix" });
    this.mixEl.open = init.mixOpen;
    this.mixEl.createEl("summary", { cls: "bsb-sb-mix-title", text: "Mix" });
    this.mixBody = this.mixEl.createDiv({ cls: "bsb-sb-mix-body" });
    this.mixEl.addEventListener("toggle", () =>
      handlers.onMixToggle(this.mixEl.open),
    );
    this.setMix(init.mix);

    this.setPauseAction(init.pause);
    this.setDuck(init.duck);
    this.setLocked(init.locked);

    // View control: folders is the only view for now.
    const views = bar.createDiv({
      cls: "bsb-sb-views",
      attr: { role: "group", "aria-label": "View" },
    });
    const foldersBtn = views.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-view-btn is-active",
      text: "Folders",
      attr: { type: "button", "aria-pressed": "true" },
    });
    foldersBtn.disabled = false;

    const searchRow = bar.createDiv({ cls: "bsb-sb-search-row" });
    const search = searchRow.createEl("input", {
      cls: "bsb-sb-search",
      type: "search",
      attr: {
        placeholder: "Search sounds and folders",
        "aria-label": "Search",
      },
    });
    search.value = init.query;
    search.oninput = () => handlers.onQueryChange(search.value);

    this.sortBtn = searchRow.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-sort",
      attr: { type: "button" },
    });
    this.sortBtn.onclick = () => handlers.onToggleSort();
    this.setOrder(init.order);

    // The setup page needs room and a mouse or a keyboard: it does not exist on mobile.
    if (Platform.isDesktop) {
      const pageBtn = searchRow.createEl("button", {
        cls: "bsb-sb-btn bsb-sb-page",
        attr: {
          type: "button",
          "aria-label": "Open the setup page",
          title: "Open the setup page",
        },
      });
      setIcon(pageBtn, "sliders-horizontal");
      pageBtn.onclick = () => handlers.onOpenPage();
    }
  }

  /** Opens or folds the Mix band, for a layout restored after the bar was built. */
  setMixOpen(open: boolean): void {
    this.mixEl.open = open;
  }

  /** Rebuilds the rows of the Mix band: a slider and a dice per band, a dice per sort tag. */
  setMix(rows: readonly MixRow[]): void {
    this.mixBody.empty();
    this.mixEl.toggleClass("is-empty", rows.length === 0);
    for (const row of rows) {
      // A div, not a label: a tag row has no slider, and a click on its name must not press the dice.
      const line = this.mixBody.createDiv({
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
        slider.setAttr("aria-label", `Volume of ${row.name}`);
        slider.oninput = () =>
          this.handlers.onMixVolume(row.id, Number(slider.value));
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
          "aria-label": `Play a random ${row.name} sound`,
        },
      });
      setIcon(dice, "dices");
      dice.onclick = (event) => {
        event.preventDefault();
        this.handlers.onMixRandom(row.kind, row.id);
      };
    }
  }

  /** The pause button shows what the next click does; without sound it is off. */
  setPauseAction(action: PauseAction): void {
    const label = action === "resume" ? "Resume all" : "Pause all";
    this.pauseBtn.setText(label);
    this.pauseBtn.setAttr("aria-label", label);
    this.pauseBtn.setAttr(
      "title",
      action === "pause" ? "Pause all. Click twice to cut at once." : label,
    );
    this.pauseBtn.disabled = action === "none";
  }

  setDuck(on: boolean): void {
    this.duckBtn.empty();
    setIcon(this.duckBtn, on ? "volume-1" : "volume-2");
    this.duckBtn.toggleClass("is-active", on);
    this.duckBtn.setAttr("aria-pressed", String(on));
    const label = on
      ? "Duck on: volume lowered"
      : "Duck: lower the volume for a moment";
    this.duckBtn.setAttr("aria-label", label);
    this.duckBtn.setAttr("title", label);
  }

  setLocked(locked: boolean): void {
    this.lockBtn.empty();
    setIcon(this.lockBtn, locked ? "lock" : "unlock");
    this.lockBtn.toggleClass("is-active", locked);
    this.lockBtn.setAttr("aria-pressed", String(locked));
    const label = locked
      ? "Locked: Stop all, Clear and Close are off, and no sound is cut by exclusive playback or ambience replacement"
      : "Lock Stop all, Clear and Close, and keep every playing sound";
    this.lockBtn.setAttr("aria-label", label);
    this.lockBtn.setAttr("title", label);
    this.stopAllBtn.disabled = locked;
  }

  setOrder(order: SortOrder): void {
    this.sortBtn.empty();
    setIcon(this.sortBtn, order === "asc" ? SORT_ASC_ICON : SORT_DESC_ICON);
    const label =
      order === "asc" ? "Sort by name, ascending" : "Sort by name, descending";
    this.sortBtn.setAttr("aria-label", label);
    this.sortBtn.setAttr("title", label);
  }
}
