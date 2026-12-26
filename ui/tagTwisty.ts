import { setIcon } from 'obsidian';
import { tr } from '../i18n';

/** The button that opens or closes a branch; a blank of the same width for a tag without one. */
export function createTwisty(
  host: HTMLElement,
  row: { hasChildren: boolean; open: boolean },
  name: string,
  onToggle: () => void,
): HTMLElement {
  if (!row.hasChildren) return host.createSpan({ cls: 'bsb-tag-twisty' });
  const button = host.createEl('button', {
    cls: 'bsb-tag-twisty clickable-icon',
    attr: { type: 'button', 'aria-expanded': String(row.open) },
  });
  labelTwisty(button, name);
  setIcon(button, row.open ? 'chevron-down' : 'chevron-right');
  button.addEventListener('click', onToggle);
  return button;
}

/** The name stays the same: aria-expanded says whether the branch is open. */
export function labelTwisty(button: HTMLElement, name: string): void {
  button.setAttribute('aria-label', tr('tags.children', { name }));
}
