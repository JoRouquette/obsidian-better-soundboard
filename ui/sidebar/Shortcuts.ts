import { setIcon } from "obsidian";
import { tr } from "../../i18n";

export type ShortcutSection = "favorites" | "recents" | "scenes";

export interface ShortcutSound {
  path: string;
  name: string;
}

export interface ShortcutScene {
  id: string;
  name: string;
  /** Sounds of the scene that the library still holds. */
  available: number;
}

export interface ShortcutsHandlers {
  onToggleSection(section: ShortcutSection, open: boolean): void;
  /** Reads the current state of a section, so a redraw never brings back an old one. */
  isOpen(section: ShortcutSection): boolean;
  onPick(path: string): void;
  onLaunch(sceneId: string): void;
  onEditScene(sceneId: string): void;
}

export interface ShortcutsData {
  favorites: readonly ShortcutSound[];
  recents: readonly ShortcutSound[];
  scenes: readonly ShortcutScene[];
  isDocked(path: string): boolean;
}

/** Favourites, recent sounds and scenes, above the folders. */
export class Shortcuts {
  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: ShortcutsHandlers,
  ) {}

  /** Empty sections are not drawn; the whole block is hidden when all are empty. */
  render(data: ShortcutsData): void {
    // A redraw destroys the focused button: give the focus back to the same sound.
    const active = activeDocument.activeElement;
    const focusedPath =
      active && this.host.contains(active) ? active.getAttribute("data-path") : null;
    this.host.empty();
    const none =
      data.favorites.length === 0 && data.recents.length === 0 && data.scenes.length === 0;
    this.host.toggleClass("is-empty", none);
    if (none) return;

    this.renderSounds(data, "favorites", tr("library.favorites"), data.favorites);
    this.renderSounds(data, "recents", tr("library.recent"), data.recents);
    this.renderScenes(data);

    if (focusedPath) {
      this.host
        .querySelector<HTMLElement>(`.bsb-sb-file[data-path="${CSS.escape(focusedPath)}"]`)
        ?.focus();
    }
  }

  /** Greys the sounds that cannot start again, without a full render. */
  refreshDocked(isDocked: (path: string) => boolean): void {
    for (const el of Array.from(this.host.querySelectorAll<HTMLButtonElement>(".bsb-sb-file"))) {
      const docked = isDocked(el.dataset.path ?? "");
      el.toggleClass("is-docked", docked);
      el.setAttr("aria-disabled", String(docked));
    }
  }

  private section(
    data: ShortcutsData,
    key: ShortcutSection,
    title: string,
    count: number,
  ): HTMLElement {
    const details = this.host.createEl("details", { cls: "bsb-sb-folder bsb-sb-shortcut" });
    details.open = this.handlers.isOpen(key);
    const summary = details.createEl("summary", { cls: "bsb-sb-folder-title" });
    summary.createSpan({ cls: "bsb-sb-folder-name", text: title });
    summary.createSpan({ cls: "bsb-sb-folder-count", text: String(count) });
    details.addEventListener("toggle", () => {
      if (details.open === this.handlers.isOpen(key)) return;
      this.handlers.onToggleSection(key, details.open);
    });
    return details.createDiv({ cls: "bsb-sb-folder-body" });
  }

  private renderSounds(
    data: ShortcutsData,
    key: ShortcutSection,
    title: string,
    sounds: readonly ShortcutSound[],
  ): void {
    if (sounds.length === 0) return;
    const body = this.section(data, key, title, sounds.length);
    for (const sound of sounds) {
      const docked = data.isDocked(sound.path);
      const btn = body.createEl("button", {
        cls: docked ? "bsb-sb-file is-docked" : "bsb-sb-file",
        text: sound.name,
        attr: { type: "button", title: sound.path },
      });
      btn.dataset.path = sound.path;
      btn.setAttr("aria-disabled", String(docked));
      btn.onclick = () => {
        if (btn.hasClass("is-docked")) return;
        this.handlers.onPick(sound.path);
      };
    }
  }

  private renderScenes(data: ShortcutsData): void {
    if (data.scenes.length === 0) return;
    const body = this.section(data, "scenes", tr("scenes.title"), data.scenes.length);
    for (const scene of data.scenes) {
      const row = body.createDiv({ cls: "bsb-sb-file-row" });
      const launch = row.createEl("button", {
        cls: "bsb-sb-file bsb-sb-scene",
        text: scene.name,
        attr: { type: "button", title: tr("scenes.launch", { name: scene.name }) },
      });
      launch.createSpan({ cls: "bsb-sb-folder-count", text: ` ${scene.available}` });
      launch.onclick = () => this.handlers.onLaunch(scene.id);
      const edit = row.createEl("button", {
        cls: "bsb-sb-icon-btn",
        attr: { type: "button", "aria-label": tr("scenes.renameOrDelete", { name: scene.name }) },
      });
      setIcon(edit, "pencil");
      edit.onclick = () => this.handlers.onEditScene(scene.id);
    }
  }
}