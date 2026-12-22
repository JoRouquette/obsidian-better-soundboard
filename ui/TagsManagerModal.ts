import { Modal, Notice, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import { addTag, removeTag, renameTag, type SoundTag } from "../util/soundTags";

const NAME_REFUSED = "That name is empty or already used by another tag.";

/** Creates, renames and removes the sort tags. A tag finds sounds: it has no type and no volume. */
export class TagsManagerModal extends Modal {
  private newName = "";
  /** The tag whose trash button was clicked once: a second click deletes it. */
  private confirmDeleteId: string | null = null;
  /** Put the focus back in the name field after a redraw. */
  private focusNewName = false;

  constructor(
    app: App,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Tags");
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private tags(): readonly SoundTag[] {
    return this.plugin.getSoundTags();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "A tag sorts the sounds: search finds a sound by its tags and the Mix band has a dice for each tag. It does not change how a sound plays or how loud it is; bands do that.",
    });

    for (const tag of this.tags()) this.renderTag(tag);
    if (this.tags().length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: "No tag yet. Type a name below to add one.",
      });
    }

    const add = new Setting(contentEl).setName("New tag");
    add.addText((text) => {
      text
        .setPlaceholder("Name")
        .setValue(this.newName)
        .onChange((value) => {
          this.newName = value;
        });
      text.inputEl.setAttr("aria-label", "Name of the new tag");
      text.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") this.addNewTag();
      });
      if (this.focusNewName) {
        this.focusNewName = false;
        text.inputEl.focus();
      }
    });
    add.addButton((button) =>
      button
        .setButtonText("Add")
        .setCta()
        .onClick(() => this.addNewTag()),
    );
  }

  private addNewTag(): void {
    const before = this.tags();
    const next = addTag(before, this.newName);
    if (next.length === before.length) {
      new Notice(NAME_REFUSED);
      return;
    }
    this.plugin.setSoundTags(next);
    this.newName = "";
    this.focusNewName = true;
    this.render();
  }

  private renderTag(tag: SoundTag): void {
    const setting = new Setting(this.contentEl);
    setting.addText((text) => {
      text.setValue(tag.name);
      // Committed when the field loses focus, so a half-typed name never clashes.
      text.inputEl.addEventListener("change", () => {
        const next = renameTag(this.tags(), tag.id, text.getValue());
        const renamed = next.find((candidate) => candidate.id === tag.id);
        const current = this.tags().find(
          (candidate) => candidate.id === tag.id,
        )?.name;
        if (renamed && renamed.name !== current) this.plugin.setSoundTags(next);
        else if (text.getValue().trim() !== current) new Notice(NAME_REFUSED);
        text.setValue(renamed?.name ?? current ?? tag.name);
      });
      text.inputEl.setAttr("aria-label", `Name of the tag ${tag.name}`);
    });
    const armed = this.confirmDeleteId === tag.id;
    setting.addExtraButton((button) => {
      const label = armed
        ? `Click again to delete ${tag.name}; its sounds lose it`
        : `Delete ${tag.name}; its sounds lose it`;
      button.extraSettingsEl.setAttr("aria-label", label);
      return button
        .setIcon("trash")
        .setTooltip(label)
        .onClick(() => {
          if (this.confirmDeleteId !== tag.id) {
            this.confirmDeleteId = tag.id;
            this.render();
            return;
          }
          this.confirmDeleteId = null;
          this.plugin.setSoundTags(removeTag(this.tags(), tag.id));
          this.render();
        });
    });
    if (armed) {
      setting.settingEl.addClass("mod-warning");
      setting.setDesc("Click the trash again to delete this tag.");
    }
  }
}
