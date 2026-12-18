import { setIcon } from "obsidian";
import type { SortOrder } from "../../util/libraryTree";

export interface TopBarHandlers {
  onStopAll(): void;
  onMasterChange(volume: number): void;
  onQueryChange(query: string): void;
  onToggleSort(): void;
}

export interface TopBarInit {
  master: number;
  query: string;
  order: SortOrder;
}

/** Top of the sidebar: stop all, master volume, view control, search and sort. */
export class TopBar {
  private readonly sortBtn: HTMLButtonElement;

  constructor(host: HTMLElement, handlers: TopBarHandlers, init: TopBarInit) {
    const bar = host.createDiv({ cls: "bsb-sb-top" });

    const row = bar.createDiv({ cls: "bsb-sb-top-row" });

    const stopAll = row.createEl("button", {
      cls: "bsb-sb-btn bsb-sb-stop-all",
      text: "Stop all",
      attr: { type: "button" },
    });
    stopAll.onclick = () => handlers.onStopAll();

    const master = row.createEl("label", { cls: "bsb-sb-master" });
    master.createSpan({ cls: "bsb-sb-label", text: "Master" });
    const slider = master.createEl("input", { type: "range", cls: "bsb-sb-slider" });
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.01";
    slider.value = String(init.master);
    slider.oninput = () => handlers.onMasterChange(Number(slider.value));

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

  setOrder(order: SortOrder): void {
    this.sortBtn.empty();
    setIcon(this.sortBtn, order === "asc" ? "arrow-down-a-z" : "arrow-up-z-a");
    const label = order === "asc" ? "Sort by name, ascending" : "Sort by name, descending";
    this.sortBtn.setAttr("aria-label", label);
    this.sortBtn.setAttr("title", label);
  }
}
