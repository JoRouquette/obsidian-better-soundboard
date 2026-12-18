import { setIcon } from "obsidian";
import type { PauseAction } from "../../util/globalControls";
import type { SortOrder } from "../../util/libraryTree";

export interface TopBarHandlers {
  onStopAll(): void;
  onTogglePause(): void;
  onToggleDuck(): void;
  onToggleLock(): void;
  onMasterChange(volume: number): void;
  onQueryChange(query: string): void;
  onToggleSort(): void;
}

export interface TopBarInit {
  master: number;
  pause: PauseAction;
  duck: boolean;
  locked: boolean;
  query: string;
  order: SortOrder;
}

/** Top of the sidebar: global controls, master volume, view control, search and sort. */
export class TopBar {
  private readonly sortBtn: HTMLButtonElement;
  private readonly stopAllBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly lockBtn: HTMLButtonElement;
  private readonly duckBtn: HTMLButtonElement;

  constructor(host: HTMLElement, handlers: TopBarHandlers, init: TopBarInit) {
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
    const slider = master.createEl("input", { type: "range", cls: "bsb-sb-slider" });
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
      attr: { placeholder: "Search sounds and folders", "aria-label": "Search" },
    });
    search.value = init.query;
    search.oninput = () => handlers.onQueryChange(search.value);

    this.sortBtn = searchRow.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-sort",
      attr: { type: "button" },
    });
    this.sortBtn.onclick = () => handlers.onToggleSort();
    this.setOrder(init.order);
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
    const label = on ? "Duck on: volume lowered" : "Duck: lower the volume for a moment";
    this.duckBtn.setAttr("aria-label", label);
    this.duckBtn.setAttr("title", label);
  }

  setLocked(locked: boolean): void {
    this.lockBtn.empty();
    setIcon(this.lockBtn, locked ? "lock" : "unlock");
    this.lockBtn.toggleClass("is-active", locked);
    this.lockBtn.setAttr("aria-pressed", String(locked));
    const label = locked
      ? "Locked: Stop all, Clear and Close are off"
      : "Lock Stop all, Clear and Close";
    this.lockBtn.setAttr("aria-label", label);
    this.lockBtn.setAttr("title", label);
    this.stopAllBtn.disabled = locked;
  }

  setOrder(order: SortOrder): void {
    this.sortBtn.empty();
    setIcon(this.sortBtn, order === "asc" ? "arrow-down-a-z" : "arrow-up-z-a");
    const label = order === "asc" ? "Sort by name, ascending" : "Sort by name, descending";
    this.sortBtn.setAttr("aria-label", label);
    this.sortBtn.setAttr("title", label);
  }
}
