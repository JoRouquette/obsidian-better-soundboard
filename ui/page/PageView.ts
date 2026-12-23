import { ItemView, Platform, type WorkspaceLeaf } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { parseLibraryMode, type LibraryMode } from "../../util/libraryView";
import IsolatedPlayer from "./IsolatedPlayer";
import LibraryPanel from "./LibraryPanel";
import ScenePanel from "./ScenePanel";
import {
  PAGE_TABS,
  parsePageTab,
  tabForKey,
  type PageTab,
} from "../../util/pageTabs";

export const VIEW_TYPE_BSB_PAGE = "bsb-page-view";

const TAB_LABELS: Record<PageTab, string> = {
  library: "Library",
  scene: "Scene",
  settings: "Usage settings",
};

/** What each panel is for. The content comes with the next releases of the page. */
const PANEL_HINTS: Record<PageTab, string> = {
  library:
    "Browse the sounds, filter them by tag, listen to one and mark favorites.",
  scene: "Compose a scene from your sounds and set their order.",
  settings: "Set the tags, the scenes and the volume of each band.",
};

let nextInstance = 0;

/**
 * The setup page: a full-size tab to prepare the soundboard, never to play it.
 * The sidebar stays the player. Desktop only; on mobile the page only says so.
 */
export default class PageView extends ItemView {
  private tab: PageTab = "library";
  private readonly idPrefix = `bsb-pg-${nextInstance++}`;
  private tabButtons = new Map<PageTab, HTMLButtonElement>();
  private panels = new Map<PageTab, HTMLElement>();
  private headings = new Map<PageTab, HTMLElement>();
  private libraryMode: LibraryMode = "all";
  private libraryPanel: LibraryPanel | undefined;
  private scenePanel: ScenePanel | undefined;
  private sceneId: string | undefined;
  private player: IsolatedPlayer | undefined;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_BSB_PAGE;
  }

  getDisplayText(): string {
    return "Soundboard setup";
  }

  getIcon(): string {
    return "sliders-horizontal";
  }

  getState(): Record<string, unknown> {
    return { tab: this.tab, mode: this.libraryMode, scene: this.sceneId };
  }

  async setState(state: unknown): Promise<void> {
    const raw: Record<string, unknown> =
      state && typeof state === "object"
        ? (state as Record<string, unknown>)
        : {};
    if (raw.mode !== undefined) {
      this.libraryMode = parseLibraryMode(raw.mode);
      this.libraryPanel?.setMode(this.libraryMode);
    }
    if (typeof raw.scene === "string" && raw.scene !== "") {
      this.sceneId = raw.scene;
      this.scenePanel?.setSelected(this.sceneId);
    }
    this.select(parsePageTab(raw.tab), false);
    await Promise.resolve();
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("bsb-pg");
    this.build();
    await Promise.resolve();
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.removeClass("bsb-pg");
    this.tabButtons.clear();
    this.panels.clear();
    this.headings.clear();
    this.libraryPanel = undefined;
    this.scenePanel = undefined;
    this.player = undefined;
    await Promise.resolve();
  }

  /** Redraws what the plugin data feeds: the library, the favourites, the tags. */
  refresh(): void {
    this.libraryPanel?.refresh();
    this.scenePanel?.refresh();
  }

  /** Puts the focus on the selected tab, for a page opened by the user. */
  focusActiveTab(): void {
    this.tabButtons.get(this.tab)?.focus();
  }

  private build(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.tabButtons.clear();
    this.panels.clear();
    this.headings.clear();

    if (!Platform.isDesktop) {
      contentEl.createEl("p", {
        cls: "bsb-pg-mobile",
        text: "The setup page is for the desktop app. Use the sidebar on this device.",
      });
      return;
    }

    const tabList = contentEl.createDiv({
      cls: "bsb-pg-tabs",
      attr: { role: "tablist", "aria-label": "Sections of the setup page" },
    });
    for (const tab of PAGE_TABS) {
      const button = tabList.createEl("button", {
        cls: "bsb-pg-tab",
        text: TAB_LABELS[tab],
        attr: {
          type: "button",
          role: "tab",
          id: `${this.idPrefix}-tab-${tab}`,
          "aria-controls": `${this.idPrefix}-panel-${tab}`,
        },
      });
      this.tabButtons.set(tab, button);
      this.registerDomEvent(button, "click", () => this.select(tab, true));
    }
    this.registerDomEvent(tabList, "keydown", (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
        return;
      const focused = PAGE_TABS.find(
        (tab) => this.tabButtons.get(tab) === event.target,
      );
      if (!focused) return;
      const target = tabForKey(focused, event.key);
      if (!target) return;
      event.preventDefault();
      this.moveFocus(target);
    });

    // Leaving the tabs puts the Tab stop back on the selected one.
    this.registerDomEvent(tabList, "focusout", (event: FocusEvent) => {
      const next = event.relatedTarget;
      // No instanceof: in a popout window the node belongs to another realm.
      if (next && tabList.contains(next as Node)) return;
      this.select(this.tab, false);
    });

    for (const tab of PAGE_TABS) {
      const panel = contentEl.createDiv({
        cls: "bsb-pg-panel",
        attr: {
          role: "tabpanel",
          id: `${this.idPrefix}-panel-${tab}`,
          "aria-labelledby": `${this.idPrefix}-tab-${tab}`,
          // A panel without control must be reachable with Tab itself.
          ...(tab === "library" ? {} : { tabindex: "0" }),
        },
      });
      const heading = panel.createEl("h2", {
        cls: "bsb-pg-heading",
        text: TAB_LABELS[tab],
        attr: { tabindex: "-1" },
      });
      if (tab === "library") {
        this.player = new IsolatedPlayer(panel, this.plugin);
        this.addChild(this.player);
        // A page that is hidden (another sheet in the pane, another tab) ends the listening.
        const stopWhenHidden = (): void => {
          if (this.containerEl.isShown()) return;
          this.player?.leave();
          this.scenePanel?.leave();
        };
        this.registerEvent(
          this.app.workspace.on("active-leaf-change", stopWhenHidden),
        );
        this.registerEvent(
          this.app.workspace.on("layout-change", stopWhenHidden),
        );
        this.libraryPanel = new LibraryPanel(
          panel,
          this.plugin,
          this.player,
          this.libraryMode,
          (mode) => {
            this.libraryMode = mode;
            this.app.workspace.requestSaveLayout();
          },
        );
        this.addChild(this.libraryPanel);
      } else if (tab === "scene") {
        this.scenePanel = new ScenePanel(
          panel,
          this.plugin,
          this.sceneId,
          (id) => {
            this.sceneId = id;
            this.app.workspace.requestSaveLayout();
          },
        );
        this.addChild(this.scenePanel);
      } else {
        panel.createEl("p", { cls: "bsb-pg-hint", text: PANEL_HINTS[tab] });
      }
      this.panels.set(tab, panel);
      this.headings.set(tab, heading);
    }
    this.select(this.tab, false);
  }

  /** Shows one panel. With `focusHeading`, the focus goes to its title, for a keyboard or mouse choice. */
  private select(tab: PageTab, focusHeading: boolean): void {
    this.tab = tab;
    // Listening belongs to the Library tab: leaving it ends the sound.
    if (tab !== "library") this.player?.leave();
    if (tab !== "scene") this.scenePanel?.leave();
    for (const candidate of PAGE_TABS) {
      const active = candidate === tab;
      const button = this.tabButtons.get(candidate);
      button?.setAttr("aria-selected", String(active));
      button?.setAttr("tabindex", active ? "0" : "-1");
      const panel = this.panels.get(candidate);
      if (panel) panel.hidden = !active;
    }
    if (focusHeading) {
      this.headings.get(tab)?.focus();
      // The chosen tab is part of the layout, saved now and not at the next unrelated save.
      this.app.workspace.requestSaveLayout();
    }
  }

  /** Moves the focus between the tabs without choosing one: Enter or Space chooses. */
  private moveFocus(tab: PageTab): void {
    for (const candidate of PAGE_TABS) {
      this.tabButtons
        .get(candidate)
        ?.setAttr("tabindex", candidate === tab ? "0" : "-1");
    }
    this.tabButtons.get(tab)?.focus();
  }
}
