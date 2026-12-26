import { Component, type Workspace } from 'obsidian';
import { bottomInset } from '../util/bottomInset';

/**
 * A bar at the bottom of the window (the status bar, with some themes) can sit on top of
 * a view. How much it covers is measured and handed to the stylesheet in
 * `--bsb-bottom-inset`, so that the last controls of the view stay in reach.
 */
export default class BottomInsetWatcher extends Component {
  private observer: ResizeObserver | undefined;
  private bar: HTMLElement | undefined;
  private inset = 0;

  constructor(
    private readonly el: HTMLElement,
    private readonly workspace: Workspace,
  ) {
    super();
  }

  onload(): void {
    const win = this.el.win as Window & typeof globalThis;
    const update = () => this.update();
    this.observer = new win.ResizeObserver(update);
    // The padding changes the content box, not the border box: it must not wake the observer.
    this.observer.observe(this.el, { box: 'border-box' });
    this.registerDomEvent(win, 'resize', update);
    this.registerEvent(this.workspace.on('layout-change', update));
    this.registerEvent(this.workspace.on('css-change', update));
    update();
  }

  onunload(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.bar = undefined;
    this.inset = 0;
    this.el.style.removeProperty('--bsb-bottom-inset');
  }

  private update(): void {
    if (!this.observer) return;
    const bar = this.el.doc.querySelector<HTMLElement>('.status-bar') ?? undefined;
    if (bar !== this.bar) {
      if (this.bar) this.observer.unobserve(this.bar);
      if (bar) this.observer.observe(bar);
      this.bar = bar;
    }
    const inset = bottomInset(
      this.el.getBoundingClientRect(),
      bar ? bar.getBoundingClientRect() : null,
    );
    if (inset === this.inset) return;
    this.inset = inset;
    this.el.style.setProperty('--bsb-bottom-inset', `${inset}px`);
  }
}
