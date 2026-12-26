import { Modal, Setting, type App } from 'obsidian';
import { MAX_SCENE_NAME } from '../../util/collections';
import { tr } from '../../i18n';

export interface SceneNameOptions {
  title: string;
  name: string;
  submitLabel: string;
  onSubmit(name: string): void;
  /** When given, a delete button appears; it asks for a second click. */
  onDelete?: () => void;
}

/** Asks for the name of a scene, and offers to delete it when it exists. */
export class SceneNameModal extends Modal {
  private name: string;

  constructor(
    app: App,
    private readonly options: SceneNameOptions,
  ) {
    super(app);
    this.name = options.name;
  }

  onOpen(): void {
    this.setTitle(this.options.title);
    const { contentEl } = this;

    new Setting(contentEl).setName(tr('common.name')).addText((text) => {
      text.setValue(this.name).onChange((value) => {
        this.name = value;
      });
      text.inputEl.maxLength = MAX_SCENE_NAME;
      text.inputEl.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        // The window gives the focus back to its opener: Enter must not press that button again.
        event.preventDefault();
        this.submit();
      });
      window.setTimeout(() => text.inputEl.focus(), 0);
    });

    const actions = new Setting(contentEl);
    actions.addButton((button) =>
      button
        .setButtonText(this.options.submitLabel)
        .setCta()
        .onClick(() => this.submit()),
    );
    const onDelete = this.options.onDelete;
    if (onDelete) {
      let armed = false;
      actions.addButton((button) =>
        button.setButtonText(tr('scenes.delete')).onClick(() => {
          if (!armed) {
            armed = true;
            button.setButtonText(tr('common.clickAgainDelete'));
            button.buttonEl.addClass('mod-warning');
            return;
          }
          onDelete();
          this.close();
        }),
      );
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private submit(): void {
    this.options.onSubmit(this.name);
    this.close();
  }
}
