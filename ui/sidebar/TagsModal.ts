import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { isFavorite } from "../../util/collections";
import { makePrincipalId, principalTag, toggleTagId } from "../../util/soundTags";

/** Ticks the tags of one sound; the main tag decides its behaviour. */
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
    this.setTitle(`Tags of ${this.soundName}`);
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
          if (value === isFavorite(this.plugin.getCollections().favorites, this.path)) return;
          this.plugin.toggleFavoritePath(this.path);
        }),
    );

    const tags = this.plugin.getSoundTags();
    if (tags.length === 0) {
      contentEl.createEl("p", {
        text: "No tag yet. Create tags in the plugin settings, in the Tags section.",
      });
      return;
    }

    const ids = this.plugin.getTagIdsForPath(this.path);
    const mainId = principalTag(ids, tags)?.id;
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "The main tag sets the volume, the loop and the ambience replacement. A sound without a tag plays as an effect.",
    });

    for (const tag of tags) {
      const has = ids.includes(tag.id);
      const setting = new Setting(contentEl).setName(tag.name).setDesc(tag.type);
      setting.addToggle((toggle) =>
        toggle.setValue(has).onChange((value) => {
          if (value === this.plugin.getTagIdsForPath(this.path).includes(tag.id)) return;
          const current = this.plugin.getTagIdsForPath(this.path);
          this.plugin.setTagIdsForPath(this.path, toggleTagId(current, tag.id));
          this.render();
        }),
      );
      if (!has) continue;
      setting.addButton((button) =>
        button
          .setButtonText(tag.id === mainId ? "Main tag" : "Make main")
          .setDisabled(tag.id === mainId)
          .onClick(() => {
            const current = this.plugin.getTagIdsForPath(this.path);
            this.plugin.setTagIdsForPath(this.path, makePrincipalId(current, tag.id));
            this.render();
          }),
      );
    }
  }
}