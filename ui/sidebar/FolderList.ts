import { setIcon } from 'obsidian';
import { treeFiles, type FolderNode, type TreeFile } from '../../util/libraryTree';
import { isExpanded } from '../../util/folderExpansion';
import { tr } from '../../i18n';

const LONG_PRESS_MS = 500;
const LONG_PRESS_GUARD_MS = 800;

export interface FolderListHandlers {
  onToggle(path: string, open: boolean): void;
  onPick(file: TreeFile): void;
  /** Right click, or long press on a touch screen: the tags of the sound. */
  onMenu(file: TreeFile): void;
  /** The star of a sound: adds it to the favourites or removes it. */
  onFavorite(path: string): void;
  /** The dice of a folder: plays one of its sounds at random. `scope` names the folder. */
  onRandom(scope: string, files: readonly TreeFile[]): void;
}

export interface FolderListOptions {
  expanded: readonly string[];
  /** Opens every folder while a search is active, without touching the saved state. */
  forceOpen: boolean;
  /** True for a sound that cannot start again now (a music or an ambience already in the dock). */
  isDocked(path: string): boolean;
  isFavorite(path: string): boolean;
  emptyText: string;
}

/** The folders and their sounds, as nested details elements. */
export class FolderList {
  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: FolderListHandlers,
  ) {}

  render(tree: readonly FolderNode[], options: FolderListOptions): void {
    this.host.empty();
    if (tree.length === 0) {
      this.host.createDiv({ cls: 'bsb-sb-empty', text: options.emptyText });
      return;
    }
    for (const node of tree) this.renderNode(this.host, node, options);
  }

  /** Greys the sounds that cannot start again, without a full render. */
  refreshDocked(isDocked: (path: string) => boolean): void {
    for (const el of Array.from(this.host.querySelectorAll<HTMLButtonElement>('.bsb-sb-file'))) {
      const docked = isDocked(el.dataset.path ?? '');
      el.toggleClass('is-docked', docked);
      el.setAttr('aria-disabled', String(docked));
    }
  }

  /** Updates the stars after a change of the favourites, without a full render. */
  refreshFavorites(isFavorite: (path: string) => boolean): void {
    for (const el of Array.from(this.host.querySelectorAll<HTMLButtonElement>('.bsb-sb-star'))) {
      const favorite = isFavorite(el.dataset.path ?? '');
      el.toggleClass('is-active', favorite);
      el.setAttr('aria-pressed', String(favorite));
    }
  }

  private renderNode(parent: HTMLElement, node: FolderNode, options: FolderListOptions): void {
    const details = parent.createEl('details', { cls: 'bsb-sb-folder' });
    details.dataset.path = node.path;
    details.open = options.forceOpen || isExpanded(options.expanded, node.path);

    const summary = details.createEl('summary', { cls: 'bsb-sb-folder-title' });
    summary.createSpan({ cls: 'bsb-sb-folder-name', text: node.name });
    summary.createSpan({ cls: 'bsb-sb-folder-count', text: String(node.files.length) });
    const dice = summary.createEl('button', {
      cls: 'bsb-sb-icon-btn bsb-sb-dice',
      attr: { type: 'button', 'aria-label': tr('folder.random', { name: node.name }) },
    });
    setIcon(dice, 'dices');
    dice.onclick = (event) => {
      // The dice sits in the title of the folder: it must not open or close it.
      event.preventDefault();
      event.stopPropagation();
      this.handlers.onRandom(`folder:${node.path}`, treeFiles([node]));
    };

    details.addEventListener('toggle', () => {
      if (options.forceOpen) return;
      if (details.open === isExpanded(options.expanded, node.path)) return;
      this.handlers.onToggle(node.path, details.open);
    });

    const body = details.createDiv({ cls: 'bsb-sb-folder-body' });
    for (const file of node.files) {
      const docked = options.isDocked(file.path);
      const row = body.createDiv({ cls: 'bsb-sb-file-row' });
      const btn = row.createEl('button', {
        cls: docked ? 'bsb-sb-file is-docked' : 'bsb-sb-file',
        text: file.name.replace(/\.[^./]+$/, ''),
        attr: { type: 'button', title: file.name },
      });
      btn.dataset.path = file.path;
      btn.setAttr('aria-disabled', String(docked));
      // Not `disabled`: a disabled button gets no right click, and the tags stay reachable.
      let longPressed = false;
      btn.onclick = () => {
        if (longPressed) {
          longPressed = false;
          return;
        }
        if (btn.hasClass('is-docked')) return;
        this.handlers.onPick(file);
      };
      btn.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        // A long press already opened the menu: the system event must not open a second one.
        if (longPressed) return;
        this.handlers.onMenu(file);
      });
      this.watchLongPress(btn, () => {
        longPressed = true;
        // The release of the finger must not count as a tap, but only that one.
        window.setTimeout(() => (longPressed = false), LONG_PRESS_GUARD_MS);
        this.handlers.onMenu(file);
      });

      const favorite = options.isFavorite(file.path);
      const star = row.createEl('button', {
        cls: favorite ? 'bsb-sb-icon-btn bsb-sb-star is-active' : 'bsb-sb-icon-btn bsb-sb-star',
        attr: {
          type: 'button',
          'aria-label': tr('detail.favorite'),
          'aria-pressed': String(favorite),
        },
      });
      star.dataset.path = file.path;
      setIcon(star, 'star');
      star.onclick = () => this.handlers.onFavorite(file.path);
    }
    for (const child of node.children) this.renderNode(body, child, options);
  }

  /** A long press with a finger opens the menu; a mouse uses the right click. */
  private watchLongPress(el: HTMLElement, onLongPress: () => void): void {
    let timer: number | undefined;
    const cancel = () => {
      if (timer === undefined) return;
      window.clearTimeout(timer);
      timer = undefined;
    };
    el.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch') return;
      cancel();
      timer = window.setTimeout(() => {
        timer = undefined;
        onLongPress();
      }, LONG_PRESS_MS);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointermove', 'pointerleave']) {
      el.addEventListener(type, cancel);
    }
  }
}
