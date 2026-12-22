import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { isFavorite } from "../../util/collections";
import { DEFAULT_BAND_NAMES } from "../../util/bands";
import { TAG_TYPES, isTagType, toggleTagId } from "../../util/soundTags";

const NO_OVERWRITE = "";

/** Sets the sort tags, the default band and the overwrite of one sound. */
export class TagsModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: BetterSoundboardPlugin,
    private readonly path: string,
    private readonly soundName: string,
    private readonly onDone?: () => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(`${this.soundName}: band and tags`);
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
    this.onDone?.();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    new Setting(contentEl).setName("Favorite").addToggle((toggle) =>
      toggle
        .setValue(isFavorite(this.plugin.getCollections().favorites, this.path))
        .onChange((value) => {
          if (
            value ===
            isFavorite(this.plugin.getCollections().favorites, this.path)
          )
            return;
          this.plugin.toggleFavoritePath(this.path);
        }),
    );

    this.renderBands();
    this.renderTags();
  }

  /** The default band and the overwrite decide the behaviour and the volume of the sound. */
  private renderBands(): void {
    const { contentEl } = this;
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "The band sets the loop, the ambience replacement and the volume of the sound.",
    });
    const current = this.plugin.getBandsForPath(this.path);
    const userBands = this.plugin.getUserBands();
    const active = this.plugin.getActiveBandForPath(this.path);
    const activeName =
      userBands.find((band) => band.id === active.id)?.name ??
      (isTagType(active.id) ? DEFAULT_BAND_NAMES[active.id] : active.id);
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: `Active band: ${activeName}.`,
    });

    new Setting(contentEl)
      .setName("Default band")
      .setDesc("A sound with no band of its own plays as an effect.")
      .addDropdown((dropdown) => {
        for (const type of TAG_TYPES)
          dropdown.addOption(type, DEFAULT_BAND_NAMES[type]);
        dropdown.setValue(current.band ?? "effect").onChange((value) => {
          if (!isTagType(value)) return;
          const now = this.plugin.getBandsForPath(this.path);
          this.plugin.setBandsForPath(this.path, value, now.overwrite);
          this.render();
        });
      });

    if (userBands.length === 0) {
      contentEl.createEl("p", {
        cls: "setting-item-description",
        text: "Add your own bands in the plugin settings, with Manage bands.",
      });
      return;
    }
    new Setting(contentEl)
      .setName("Overwrite band")
      .setDesc(
        "Plays with this band instead of the default one, including its volume.",
      )
      .addDropdown((dropdown) => {
        dropdown.addOption(NO_OVERWRITE, "None");
        for (const band of userBands)
          dropdown.addOption(band.id, `${band.name} (${band.type})`);
        dropdown
          .setValue(current.overwrite ?? NO_OVERWRITE)
          .onChange((value) => {
            const now = this.plugin.getBandsForPath(this.path);
            this.plugin.setBandsForPath(
              this.path,
              now.band,
              value === NO_OVERWRITE ? undefined : value,
            );
            this.render();
          });
      });
  }

  private renderTags(): void {
    const { contentEl } = this;
    const tags = this.plugin.getSoundTags();
    if (tags.length === 0) {
      contentEl.createEl("p", {
        text: "No tag yet. Create tags in the plugin settings, in the Tags section.",
      });
      return;
    }

    const ids = this.plugin.getTagIdsForPath(this.path);
    for (const tag of tags) {
      new Setting(contentEl).setName(tag.name).addToggle((toggle) =>
        toggle.setValue(ids.includes(tag.id)).onChange((value) => {
          if (
            value === this.plugin.getTagIdsForPath(this.path).includes(tag.id)
          )
            return;
          const now = this.plugin.getTagIdsForPath(this.path);
          this.plugin.setTagIdsForPath(this.path, toggleTagId(now, tag.id));
        }),
      );
    }
  }
}
