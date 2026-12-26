import { setIcon } from 'obsidian';
import { SliderRegistry } from '../../util/sliderRegistry';
import { loopAppliesNow, toggleAction, type DockEntry } from '../../util/dockState';
import { tr } from '../../i18n';
import { addVolumeReadout, refreshVolumeReadouts } from './volumeReadout';

export interface DockHandlers {
  onToggle(path: string): void;
  onLoop(path: string): void;
  onVolume(path: string, volume: number, source: HTMLInputElement): void;
  onClose(path: string): void;
  onClear(): void;
  /** Saves the sounds of the dock as a scene. */
  onSaveScene(): void;
}

/** Sounds started from the list, with their own controls. */
export class Dock {
  private readonly sliders = new SliderRegistry<HTMLInputElement>();
  private adjusting = false;
  private locked = false;
  private pending?: readonly DockEntry[];

  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: DockHandlers,
  ) {}

  render(entries: readonly DockEntry[]): void {
    // A rebuild would destroy the slider under the finger: wait for the release.
    if (this.adjusting) {
      this.pending = entries;
      return;
    }
    this.pending = undefined;
    const scrollTop = this.host.scrollTop;
    this.sliders.clear();
    this.host.empty();
    this.host.toggleClass('is-empty', entries.length === 0);
    if (entries.length === 0) return;

    const header = this.host.createDiv({ cls: 'bsb-sb-dock-header' });
    header.createSpan({ cls: 'bsb-sb-label', text: tr('dock.playing') });
    const actions = header.createDiv({ cls: 'bsb-sb-dock-actions' });
    const scene = actions.createEl('button', {
      cls: 'bsb-sb-btn bsb-sb-dock-scene',
      text: tr('dock.saveAsScene'),
      attr: { type: 'button', 'aria-label': tr('dock.saveDock') },
    });
    scene.onclick = () => this.handlers.onSaveScene();
    const clear = actions.createEl('button', {
      cls: 'bsb-sb-btn bsb-sb-dock-clear',
      text: tr('dock.clearButton'),
      attr: { type: 'button', 'aria-label': tr('dock.clear') },
    });
    clear.disabled = this.locked;
    clear.onclick = () => this.handlers.onClear();

    const list = this.host.createDiv({ cls: 'bsb-sb-dock-list' });
    for (const entry of entries) this.renderRow(list, entry);
    this.host.scrollTop = scrollTop;
  }

  /** While locked, Clear and Close are off. */
  setLocked(locked: boolean): void {
    this.locked = locked;
  }

  setVolume(path: string, volume: number, source?: HTMLInputElement): void {
    this.sliders.sync(path, volume, source);
    refreshVolumeReadouts(this.host);
  }

  /** Writes the remaining time of a row, or clears it with an empty text. */
  setRemaining(path: string, text: string): void {
    for (const el of Array.from(
      this.host.querySelectorAll<HTMLElement>('.bsb-sb-dock-remaining'),
    )) {
      if (el.dataset.path !== path) continue;
      if (el.getText() !== text) el.setText(text);
    }
  }

  clear(): void {
    this.adjusting = false;
    this.pending = undefined;
    this.sliders.clear();
  }

  private renderRow(list: HTMLElement, entry: DockEntry): void {
    const row = list.createDiv({ cls: `bsb-sb-dock-row is-${entry.state}` });

    const title = row.createDiv({ cls: 'bsb-sb-dock-title' });
    title.createSpan({ cls: 'bsb-sb-dock-name', text: entry.name, attr: { title: entry.name } });
    if (entry.instances > 1) {
      title.createSpan({
        cls: 'bsb-sb-dock-count',
        text: `×${entry.instances}`,
        attr: { title: tr('dock.instances', { count: entry.instances }) },
      });
    }

    const remaining = title.createSpan({
      cls: 'bsb-sb-dock-remaining',
      attr: { title: tr('dock.timeLeft') },
    });
    remaining.dataset.path = entry.path;

    const controls = row.createDiv({ cls: 'bsb-sb-dock-controls' });

    const action = toggleAction(entry);
    const play = controls.createEl('button', {
      cls: 'bsb-sb-icon-btn',
      attr: {
        type: 'button',
        'aria-label':
          action === 'pause'
            ? tr('common.pause')
            : action === 'resume'
              ? tr('common.resume')
              : tr('dock.playAgain'),
      },
    });
    setIcon(play, action === 'pause' ? 'pause' : 'play');
    play.onclick = () => this.handlers.onToggle(entry.path);

    const loop = controls.createEl('button', {
      cls: entry.loop ? 'bsb-sb-icon-btn is-active' : 'bsb-sb-icon-btn',
      attr: {
        type: 'button',
        'aria-label': loopAppliesNow(entry) ? tr('dock.loop') : tr('dock.loopNext'),
        'aria-pressed': String(entry.loop),
      },
    });
    setIcon(loop, 'repeat');
    loop.onclick = () => this.handlers.onLoop(entry.path);

    const volume = controls.createEl('input', { type: 'range', cls: 'bsb-sb-slider' });
    volume.min = '0';
    volume.max = '1';
    volume.step = '0.01';
    volume.value = String(entry.volume);
    volume.setAttr('aria-label', tr('dock.volume'));
    this.sliders.register(entry.path, volume);
    const release = () => {
      this.adjusting = false;
      if (this.pending) this.render(this.pending);
    };
    volume.addEventListener('pointerdown', () => {
      this.adjusting = true;
    });
    volume.addEventListener('pointerup', release);
    volume.addEventListener('pointercancel', release);
    volume.addEventListener('change', release);
    volume.oninput = () => this.handlers.onVolume(entry.path, Number(volume.value), volume);
    addVolumeReadout(volume);

    const close = controls.createEl('button', {
      cls: 'bsb-sb-icon-btn',
      attr: { type: 'button', 'aria-label': tr('common.close') },
    });
    setIcon(close, 'x');
    close.disabled = this.locked;
    close.onclick = () => this.handlers.onClose(entry.path);
  }
}
