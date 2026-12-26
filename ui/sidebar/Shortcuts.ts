import { setIcon } from 'obsidian';
import { tr } from '../../i18n';
import type { SidebarTab } from '../../util/sidebarTabs';

/** The tabs this list draws; the folders have their own. */
export type ShortcutTab = Exclude<SidebarTab, 'folders'>;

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
  onPick(path: string): void;
  onLaunch(sceneId: string): void;
  onEditScene(sceneId: string): void;
}

export interface ShortcutsData {
  favorites: readonly ShortcutSound[];
  recents: readonly ShortcutSound[];
  scenes: readonly ShortcutScene[];
  isDocked(path: string): boolean;
  emptyText: string;
}

/** The favourites, the recent sounds or the scenes, one tab at a time. */
export class Shortcuts {
  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: ShortcutsHandlers,
  ) {}

  render(tab: ShortcutTab, data: ShortcutsData): void {
    // A redraw destroys the focused button: give the focus back to the same sound.
    const active = activeDocument.activeElement;
    const focusedPath =
      active && this.host.contains(active) ? active.getAttribute('data-path') : null;
    this.host.empty();
    if (data[tab].length === 0) {
      this.host.createDiv({ cls: 'bsb-sb-empty', text: data.emptyText });
      return;
    }

    if (tab === 'scenes') this.renderScenes(data);
    else this.renderSounds(data, data[tab]);

    if (focusedPath) {
      this.host
        .querySelector<HTMLElement>(`.bsb-sb-file[data-path="${CSS.escape(focusedPath)}"]`)
        ?.focus();
    }
  }

  /** Greys the sounds that cannot start again, without a full render. */
  refreshDocked(isDocked: (path: string) => boolean): void {
    for (const el of Array.from(this.host.querySelectorAll<HTMLButtonElement>('.bsb-sb-file'))) {
      const docked = isDocked(el.dataset.path ?? '');
      el.toggleClass('is-docked', docked);
      el.setAttr('aria-disabled', String(docked));
    }
  }

  private renderSounds(data: ShortcutsData, sounds: readonly ShortcutSound[]): void {
    for (const sound of sounds) {
      const docked = data.isDocked(sound.path);
      const btn = this.host.createEl('button', {
        cls: docked ? 'bsb-sb-file is-docked' : 'bsb-sb-file',
        text: sound.name,
        attr: { type: 'button', title: sound.path },
      });
      btn.dataset.path = sound.path;
      btn.setAttr('aria-disabled', String(docked));
      btn.onclick = () => {
        if (btn.hasClass('is-docked')) return;
        this.handlers.onPick(sound.path);
      };
    }
  }

  private renderScenes(data: ShortcutsData): void {
    for (const scene of data.scenes) {
      const row = this.host.createDiv({ cls: 'bsb-sb-file-row' });
      const launch = row.createEl('button', {
        cls: 'bsb-sb-file bsb-sb-scene',
        text: scene.name,
        attr: { type: 'button', title: tr('scenes.launch', { name: scene.name }) },
      });
      launch.createSpan({ cls: 'bsb-sb-folder-count', text: ` ${scene.available}` });
      launch.onclick = () => this.handlers.onLaunch(scene.id);
      const edit = row.createEl('button', {
        cls: 'bsb-sb-icon-btn',
        attr: { type: 'button', 'aria-label': tr('scenes.renameOrDelete', { name: scene.name }) },
      });
      setIcon(edit, 'pencil');
      edit.onclick = () => this.handlers.onEditScene(scene.id);
    }
  }
}
