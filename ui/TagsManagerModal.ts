import { Modal, Notice, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  addTag,
  moveTag,
  orderTags,
  parentChoices,
  removeTag,
  renameTag,
  tagPath,
  type SoundTag,
} from "../util/soundTags";
import { tr } from "../i18n";

/** Creates, renames and removes the sort tags. A tag finds sounds: it has no type and no volume. */
export class TagsManagerModal extends Modal {
  private newName = "";
  /** The parent of the next new tag; empty for the top level. */
  private newParent = "";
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
    this.setTitle(tr("settings.tags"));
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
      text: tr("tags.intro"),
    });

    for (const { tag, depth } of orderTags(this.tags()))
      this.renderTag(tag, depth);
    if (this.tags().length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: tr("tags.empty"),
      });
    }

    const add = new Setting(contentEl).setName(tr("tags.new"));
    add.addText((text) => {
      text
        .setPlaceholder(tr("common.name"))
        .setValue(this.newName)
        .onChange((value) => {
          this.newName = value;
        });
      text.inputEl.setAttr("aria-label", tr("tags.newName"));
      text.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") this.addNewTag();
      });
      if (this.focusNewName) {
        this.focusNewName = false;
        text.inputEl.focus();
      }
    });
    add.addDropdown((dropdown) => {
      this.fillParents(dropdown.selectEl, parentChoices(this.tags()));
      if (!parentChoices(this.tags()).some((t) => t.id === this.newParent))
        this.newParent = "";
      dropdown.setValue(this.newParent).onChange((value) => {
        this.newParent = value;
      });
      dropdown.selectEl.setAttr("aria-label", tr("tags.newParent"));
    });
    add.addButton((button) =>
      button
        .setButtonText(tr("common.add"))
        .setCta()
        .onClick(() => this.addNewTag()),
    );
  }

  private addNewTag(): void {
    const before = this.tags();
    const next = addTag(
      before,
      this.newName,
      this.newParent || undefined,
    );
    if (next.length === before.length) {
      new Notice(tr("tags.nameRefused"));
      return;
    }
    this.plugin.setSoundTags(next);
    this.newName = "";
    this.focusNewName = true;
    this.render();
  }

  private fillParents(
    select: HTMLSelectElement,
    choices: readonly SoundTag[],
  ): void {
    select.createEl("option", { value: "", text: tr("tags.noParent") });
    for (const choice of choices)
      select.createEl("option", {
        value: choice.id,
        text: tagPath(this.tags(), choice.id),
      });
  }

  private renderTag(tag: SoundTag, depth: number): void {
    const setting = new Setting(this.contentEl);
    setting.settingEl.addClass("bsb-tag-row");
    setting.settingEl.setAttr("data-depth", String(depth));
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
        else if (text.getValue().trim() !== current) new Notice(tr("tags.nameRefused"));
        text.setValue(renamed?.name ?? current ?? tag.name);
      });
      text.inputEl.setAttr("aria-label", tr("tags.nameOf", { name: tag.name }));
    });
    setting.addDropdown((dropdown) => {
      this.fillParents(dropdown.selectEl, parentChoices(this.tags(), tag.id));
      dropdown.setValue(tag.parentId ?? "").onChange((value) => {
        this.plugin.setSoundTags(
          moveTag(this.tags(), tag.id, value || undefined),
        );
        this.render();
      });
      dropdown.selectEl.setAttr(
        "aria-label",
        tr("tags.parentOf", { name: tag.name }),
      );
    });
    const armed = this.confirmDeleteId === tag.id;
    setting.addExtraButton((button) => {
      const label = armed
        ? tr("tags.confirmDelete", { name: tag.name })
        : tr("tags.delete", { name: tag.name });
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
      setting.setDesc(tr("tags.confirmHint"));
    }
  }
}
