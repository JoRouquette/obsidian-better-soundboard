import { Modal, Setting, type App } from 'obsidian';
import { tr } from '../../i18n';

export interface DeleteSoundOptions {
  title: string;
  /** One sentence per line: where the file goes, and what uses the sound. */
  lines: readonly string[];
  onConfirm(): void;
}

/** Asks before a sound file is deleted. The focus starts on Cancel. */
export class DeleteSoundModal extends Modal {
  constructor(
    app: App,
    private readonly options: DeleteSoundOptions,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.options.title);
    const { contentEl } = this;
    for (const line of this.options.lines) contentEl.createEl('p', { text: line });

    const actions = new Setting(contentEl);
    actions.addButton((button) => {
      button.setButtonText(tr('common.cancel')).onClick(() => this.close());
      window.setTimeout(() => button.buttonEl.focus(), 0);
    });
    actions.addButton((button) => {
      button.setButtonText(tr('delete.confirm')).onClick(() => {
        this.close();
        this.options.onConfirm();
      });
      button.buttonEl.addClass('mod-warning');
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
