import { Modal, Notice, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  addTag,
  foldTags,
  unfoldTo,
  type TagRow,
  moveTag,
  parentChoices,
  removeTag,
  renameTag,
  tagPath,
  type SoundTag,
} from "../util/soundTags";
import { tr } from "../i18n";
import { createTwisty, labelTwisty } from "./tagTwisty";

/** Creates, renames and removes the sort tags. A tag finds sounds: it has no type and no volume. */
export class TagsManagerModal extends Modal {
  private newName = "";
  /** The parent of the next new tag; empty for the top level. */
  private newParent = "";
  /** The tag whose trash button was clicked once: a second click deletes it. */
  private confirmDeleteId: string | null = null;
  /** Put the focus back in the name field after a redraw. */
  private focusNewName = false;
  /** The tag whose parent list takes the focus back after a redraw. */
  private focusParentOf: string | null = null;
  /** The tag branches the user opened or closed. */
  private readonly unfolded = new Map<string, boolean>();
  /** The tag whose branch button takes the focus back after a redraw. */
  private focusFoldOf: string | null = null;
  /** Survives the redraws, so a screen reader hears what changed. */
  private status: HTMLElement | null = null;
  /** Writes the current names again in each row, without rebuilding it. */
  private relabel: (() => void)[] = [];

  constructor(
    app: App,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(tr("settings.tags"));
    this.status = this.modalEl.createDiv({
      cls: "bsb-tag-status",
      attr: { role: "status" },
    });
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
    this.status?.remove();
    this.status = null;
  }

  private tags(): readonly SoundTag[] {
    return this.plugin.getSoundTags();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.relabel = [];

    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: tr("tags.intro"),
    });

    const tree = this.tags().some((tag) => tag.parentId);
    for (const row of foldTags(this.tags(), this.unfolded))
      this.renderTag(row, tree);
    if (this.tags().length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: tr("tags.empty"),
      });
    }

    const add = new Setting(contentEl).setName(tr("tags.new"));
    add.settingEl.addClass("bsb-tag-add");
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
      this.relabel.push(() => {
        for (const option of Array.from(dropdown.selectEl.options))
          if (option.value)
            option.textContent = tagPath(this.tags(), option.value);
      });
    });
    add.addButton((button) =>
      button
        .setButtonText(tr("common.add"))
        .setCta()
        .onClick(() => this.addNewTag()),
    );
    // Once, after every row: each one writes its own labels.
    for (const relabel of this.relabel) relabel();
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
    unfoldTo(before, this.unfolded, this.newParent || undefined);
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

  private renderTag(row: TagRow, tree: boolean): void {
    const { tag, depth } = row;
    const setting = new Setting(this.contentEl);
    setting.settingEl.addClass("bsb-tag-row", "bsb-tag-manage");
    setting.settingEl.setAttr("data-depth", String(depth));
    if (tree) {
      const twisty = createTwisty(setting.controlEl, row, tag.name, () => {
        this.unfolded.set(tag.id, !row.open);
        this.focusFoldOf = tag.id;
        this.confirmDeleteId = null;
        this.render();
      });
      if (row.hasChildren)
        this.relabel.push(() => labelTwisty(twisty, this.nameOf(tag)));
      if (this.focusFoldOf === tag.id) {
        this.focusFoldOf = null;
        twisty.focus();
      }
    }
    setting.addText((text) => {
      text.setValue(tag.name);
      // Committed when the field loses focus, so a half-typed name never clashes.
      text.inputEl.addEventListener("change", () => {
        const next = renameTag(this.tags(), tag.id, text.getValue());
        const renamed = next.find((candidate) => candidate.id === tag.id);
        const current = this.tags().find(
          (candidate) => candidate.id === tag.id,
        )?.name;
        if (renamed && renamed.name !== current) {
          this.plugin.setSoundTags(next);
          for (const relabel of this.relabel) relabel();
        } else if (text.getValue().trim() !== current) new Notice(tr("tags.nameRefused"));
        text.setValue(renamed?.name ?? current ?? tag.name);
      });
      this.relabel.push(() =>
        text.inputEl.setAttr(
          "aria-label",
          tr("tags.nameOf", { name: this.nameOf(tag) }),
        ),
      );
    });
    setting.addDropdown((dropdown) => {
      this.fillParents(dropdown.selectEl, parentChoices(this.tags(), tag.id));
      dropdown.setValue(tag.parentId ?? "").onChange((value) => {
        this.plugin.setSoundTags(
          moveTag(this.tags(), tag.id, value || undefined),
        );
        unfoldTo(this.tags(), this.unfolded, value || undefined);
        this.focusParentOf = tag.id;
        this.render();
        if (this.status)
          this.status.textContent = tr("usage.tagMoved", {
            name: this.nameOf(tag),
          });
      });
      this.relabel.push(() => {
        dropdown.selectEl.setAttr(
          "aria-label",
          tr("tags.parentOf", { name: this.nameOf(tag) }),
        );
        for (const option of Array.from(dropdown.selectEl.options))
          if (option.value)
            option.textContent = tagPath(this.tags(), option.value);
      });
      if (this.focusParentOf === tag.id) {
        this.focusParentOf = null;
        dropdown.selectEl.focus();
      }
    });
    const armed = this.confirmDeleteId === tag.id;
    setting.addExtraButton((button) => {
      this.relabel.push(() => {
        const name = this.nameOf(tag);
        const label = armed
          ? tr("tags.confirmDelete", { name })
          : tr("tags.delete", { name });
        button.extraSettingsEl.setAttr("aria-label", label);
        button.setTooltip(label);
      });
      return button
        .setIcon("trash")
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

  private nameOf(tag: SoundTag): string {
    return this.tags().find((other) => other.id === tag.id)?.name ?? tag.name;
  }
}
