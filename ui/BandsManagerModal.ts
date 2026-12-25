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
import { tr } from "../i18n";

const TYPE_LABELS: Record<TagType, string> = {
  get ambience() { return tr("type.ambience"); },
  get music() { return tr("type.music"); },
  get effect() { return tr("type.effect"); },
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
    this.setTitle(tr("bands.title"));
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
      text: tr("bands.intro"),
    });

    for (const band of this.bands()) this.renderBand(band);
    if (this.bands().length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: tr("bands.empty"),
      });
    }

    const add = new Setting(contentEl).setName(tr("bands.new"));
    add.addText((text) => {
      text
        .setPlaceholder(tr("common.name"))
        .setValue(this.newName)
        .onChange((value) => {
          this.newName = value;
        });
      text.inputEl.setAttr("aria-label", tr("bands.newName"));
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
      dropdown.selectEl.setAttr("aria-label", tr("bands.newType"));
    });
    add.addButton((button) =>
      button
        .setButtonText(tr("common.add"))
        .setCta()
        .onClick(() => this.addNewBand()),
    );
  }

  private addNewBand(): void {
    const before = this.bands();
    const next = addBand(before, this.newName, this.newType);
    if (next.length === before.length) {
      new Notice(tr("bands.nameRefused"));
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
        else if (text.getValue().trim() !== current) new Notice(tr("bands.nameRefused"));
        text.setValue(renamed?.name ?? current ?? band.name);
      });
      text.inputEl.setAttr("aria-label", tr("bands.nameOf", { name: band.name }));
    });
    setting.addDropdown((dropdown) => {
      for (const type of TAG_TYPES) dropdown.addOption(type, TYPE_LABELS[type]);
      dropdown.setValue(band.type).onChange((value) => {
        if (isTagType(value))
          this.plugin.setUserBands(setBandType(this.bands(), band.id, value));
      });
      dropdown.selectEl.setAttr("aria-label", tr("bands.typeOf", { name: band.name }));
    });
    setting.addSlider((slider) => {
      slider
        .setLimits(0, 1, 0.01)
        .setValue(band.volume)
        .onChange((value) => {
          this.plugin.setBandVolumeFromSlider(band.id, value);
        });
      slider.sliderEl.setAttr("aria-label", tr("bands.volumeOf", { name: band.name }));
    });
    const armed = this.confirmDeleteId === band.id;
    setting.addExtraButton((button) => {
      const label = armed
        ? tr("bands.confirmDelete", { name: band.name })
        : tr("bands.delete", { name: band.name });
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
      setting.setDesc(tr("bands.confirmHint"));
    }
  }
}
