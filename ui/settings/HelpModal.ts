import { Modal, type App } from 'obsidian';
import type { CheckedKey } from '../../util/settingsValidation';
import { FIELD_NOTES } from './settingNotes';
import { tr } from '../../i18n';

const SECTIONS: { title: string; keys: CheckedKey[] }[] = [
  {
    get title() {
      return tr('settings.library');
    },
    keys: ['externalSoundFolderPath', 'rootFolder', 'folders', 'extensions'],
  },
  {
    get title() {
      return tr('settings.playback');
    },
    keys: ['defaultFadeInMs', 'defaultFadeOutMs', 'stopAllFadeOutMs'],
  },
  {
    get title() {
      return tr('settings.thumbnails');
    },
    keys: ['thumbnailFolderPath'],
  },
];

/** Explains each free field with its rule and an example. Opened from the Help button of the settings. */
export default class HelpModal extends Modal {
  constructor(app: App) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(tr('help.title'));
    const { contentEl } = this;
    contentEl.createEl('p', {
      text: tr('help.intro'),
    });
    const nav = contentEl.createEl('nav', {
      attr: { 'aria-label': tr('help.contents') },
    });
    const list = nav.createEl('ul');
    const targets: HTMLElement[] = [];
    for (const section of SECTIONS) {
      const heading = contentEl.createEl('h3', {
        text: section.title,
        attr: { tabindex: '-1' },
      });
      targets.push(heading);
      const item = list.createEl('li');
      const link = item.createEl('button', {
        text: section.title,
        attr: { type: 'button' },
      });
      link.addEventListener('click', () => {
        heading.scrollIntoView({ block: 'start' });
        heading.focus();
      });
      for (const key of section.keys) {
        const note = FIELD_NOTES[key];
        const entry = contentEl.createDiv({ cls: 'bsb-help-entry' });
        entry.createEl('h4', { text: note.name });
        entry.createEl('p', { text: note.desc });
        entry.createEl('p', { text: tr('help.rule', { rule: note.rule }) });
        const example = entry.createEl('p', { text: tr('help.example') });
        example.createEl('code', { text: note.example });
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
