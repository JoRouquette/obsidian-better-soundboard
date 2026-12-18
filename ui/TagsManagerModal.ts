import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  TAG_TYPES,
  addTag,
  removeTag,
  renameTag,
  setTagType,
  setTagVolume,
  isTagType,
  type SoundTag,
  type TagType,
} from "../util/soundTags";

const TYPE_LABELS: Record<TagType, string> = {
  ambience: "Ambience",
  music: "Music",
  effect: "Effect",
};

/** Creates, renames and removes tags; each tag has a type and a volume. */
export class TagsManagerModal extends Modal {
  private newName = "";
  private newType: TagType = "effect";
  /** The tag whose trash button was clicked once: a second click deletes it. */
  private confirmDeleteId: string | null = null;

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
      text: "The type of a tag decides how its sounds behave: an ambience loops, fades in and replaces the other ambiences; a music keeps playing; an effect can play several times at once. The volume applies to every sound whose main tag this is.",
    });

    for (const tag of this.tags()) this.renderTag(tag);
    if (this.tags().length === 0) {
      contentEl.createEl("p", { cls: "setting-item-description", text: "No tag yet." });
    }

    const add = new Setting(contentEl).setName("New tag");
    add.addText((text) =>
      text
        .setPlaceholder("Name")
        .setValue(this.newName)
        .onChange((value) => {
          this.newName = value;
        }),
    );
    add.addDropdown((dropdown) => {
      for (const type of TAG_TYPES) dropdown.addOption(type, TYPE_LABELS[type]);
      dropdown.setValue(this.newType).onChange((value) => {
        if (isTagType(value)) this.newType = value;
      });
    });
    add.addButton((button) =>
      button
        .setButtonText("Add")
        .setCta()
        .onClick(() => {
          const before = this.tags();
          const next = addTag(before, this.newName, this.newType);
          if (next.length === before.length) return;
          this.plugin.setSoundTags(next);
          this.newName = "";
          this.render();
        }),
    );
  }

  private renderTag(tag: SoundTag): void {
    const setting = new Setting(this.contentEl);
    setting.addText((text) => {
      text.setValue(tag.name);
      // Committed when the field loses focus, so a half-typed name never clashes.
      text.inputEl.addEventListener("change", () => {
        const next = renameTag(this.tags(), tag.id, text.getValue());
        const renamed = next.find((candidate) => candidate.id === tag.id);
        const current = this.tags().find((candidate) => candidate.id === tag.id)?.name;
        if (renamed && renamed.name !== current) this.plugin.setSoundTags(next);
        text.setValue(renamed?.name ?? current ?? tag.name);
      });
    });
    setting.addDropdown((dropdown) => {
      for (const type of TAG_TYPES) dropdown.addOption(type, TYPE_LABELS[type]);
      dropdown.setValue(tag.type).onChange((value) => {
        if (isTagType(value)) this.plugin.setSoundTags(setTagType(this.tags(), tag.id, value));
      });
    });
    setting.addSlider((slider) =>
      slider
        .setLimits(0, 1, 0.01)
        .setValue(tag.volume)
        .onChange((value) => {
          this.plugin.setSoundTags(setTagVolume(this.tags(), tag.id, value));
        }),
    );
    setting.addExtraButton((button) =>
      button
        .setIcon("trash")
        .setTooltip(
          this.confirmDeleteId === tag.id
            ? "Click again to delete the tag; its sounds lose it"
            : "Delete the tag; its sounds lose it",
        )
        .onClick(() => {
          if (this.confirmDeleteId !== tag.id) {
            this.confirmDeleteId = tag.id;
            this.render();
            return;
          }
          this.confirmDeleteId = null;
          this.plugin.setSoundTags(removeTag(this.tags(), tag.id));
          this.render();
        }),
    );
    if (this.confirmDeleteId === tag.id) setting.settingEl.addClass("mod-warning");
  }
}