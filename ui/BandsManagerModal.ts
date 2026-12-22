import { Modal, Notice, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  addBand,
  removeBand,
  renameBand,
  setBandType,
  type UserBand,
} from "../util/bands";
import { TAG_TYPES, isTagType, type TagType } from "../util/soundTags";

const NAME_REFUSED =
  "That name is empty, already used, or reserved (Music, Ambience and Effect are the default bands).";

const TYPE_LABELS: Record<TagType, string> = {
  ambience: "Ambience",
  music: "Music",
  effect: "Effect",
};

/**
 * Creates, renames and removes the bands added by the user. A band has a type, which decides how
 * its sounds behave, and a volume. The three default bands (music, ambience, effect) always exist
 * and are set with the sliders of the Mix band.
 */
export class BandsManagerModal extends Modal {
  private newName = "";
  private newType: TagType = "effect";
  /** The band whose trash button was clicked once: a second click deletes it. */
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
    this.setTitle("Bands");
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
    // The sliders of this window do not redraw the Mix band while they move: do it once, at the end.
    this.plugin.refreshTagViews();
  }

  private bands(): readonly UserBand[] {
    return this.plugin.getUserBands();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "A band decides how its sounds behave (its type) and how loud they are (its volume). Every sound belongs to a default band (Music, Ambience or Effect) and can play with one of your bands instead. Deleting a band sends its sounds back to their default band.",
    });

    for (const band of this.bands()) this.renderBand(band);
    if (this.bands().length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: "No band of your own yet. Type a name below to add one.",
      });
    }

    const add = new Setting(contentEl).setName("New band");
    add.addText((text) => {
      text
        .setPlaceholder("Name")
        .setValue(this.newName)
        .onChange((value) => {
          this.newName = value;
        });
      text.inputEl.setAttr("aria-label", "Name of the new band");
      text.inputEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") this.addNewBand();
      });
      if (this.focusNewName) {
        this.focusNewName = false;
        text.inputEl.focus();
      }
    });
    add.addDropdown((dropdown) => {
      for (const type of TAG_TYPES) dropdown.addOption(type, TYPE_LABELS[type]);
      dropdown.setValue(this.newType).onChange((value) => {
        if (isTagType(value)) this.newType = value;
      });
      dropdown.selectEl.setAttr("aria-label", "Type of the new band");
    });
    add.addButton((button) =>
      button
        .setButtonText("Add")
        .setCta()
        .onClick(() => this.addNewBand()),
    );
  }

  private addNewBand(): void {
    const before = this.bands();
    const next = addBand(before, this.newName, this.newType);
    if (next.length === before.length) {
      new Notice(NAME_REFUSED);
      return;
    }
    this.plugin.setUserBands(next);
    this.newName = "";
    this.focusNewName = true;
    this.render();
  }

  private renderBand(band: UserBand): void {
    const setting = new Setting(this.contentEl);
    setting.addText((text) => {
      text.setValue(band.name);
      // Committed when the field loses focus, so a half-typed name never clashes.
      text.inputEl.addEventListener("change", () => {
        const next = renameBand(this.bands(), band.id, text.getValue());
        const renamed = next.find((candidate) => candidate.id === band.id);
        const current = this.bands().find(
          (candidate) => candidate.id === band.id,
        )?.name;
        if (renamed && renamed.name !== current) this.plugin.setUserBands(next);
        else if (text.getValue().trim() !== current) new Notice(NAME_REFUSED);
        text.setValue(renamed?.name ?? current ?? band.name);
      });
      text.inputEl.setAttr("aria-label", `Name of the band ${band.name}`);
    });
    setting.addDropdown((dropdown) => {
      for (const type of TAG_TYPES) dropdown.addOption(type, TYPE_LABELS[type]);
      dropdown.setValue(band.type).onChange((value) => {
        if (isTagType(value))
          this.plugin.setUserBands(setBandType(this.bands(), band.id, value));
      });
      dropdown.selectEl.setAttr("aria-label", `Type of the band ${band.name}`);
    });
    setting.addSlider((slider) => {
      slider
        .setLimits(0, 1, 0.01)
        .setValue(band.volume)
        .onChange((value) => {
          this.plugin.setBandVolumeFromSlider(band.id, value);
        });
      slider.sliderEl.setAttr("aria-label", `Volume of ${band.name}`);
    });
    const armed = this.confirmDeleteId === band.id;
    setting.addExtraButton((button) => {
      const label = armed
        ? `Click again to delete ${band.name}; its sounds go back to their default band`
        : `Delete ${band.name}; its sounds go back to their default band`;
      button.extraSettingsEl.setAttr("aria-label", label);
      return button
        .setIcon("trash")
        .setTooltip(label)
        .onClick(() => {
          if (this.confirmDeleteId !== band.id) {
            this.confirmDeleteId = band.id;
            this.render();
            return;
          }
          this.confirmDeleteId = null;
          this.plugin.setUserBands(removeBand(this.bands(), band.id));
          this.render();
        });
    });
    if (armed) {
      setting.settingEl.addClass("mod-warning");
      setting.setDesc("Click the trash again to delete this band.");
    }
  }
}
