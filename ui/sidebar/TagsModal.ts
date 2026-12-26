import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { isFavorite } from "../../util/collections";
import {
  TAG_TYPES,
  isTagType,
  foldTags,
  tagLineage,
  tagPath,
  toggleTagId,
} from "../../util/soundTags";
import { bandName, tr } from "../../i18n";
import { createTwisty } from "../tagTwisty";

const NO_OVERWRITE = "";

/** Sets the sort tags, the default band and the overwrite of one sound. */
export class TagsModal extends Modal {
  /** The tag branches the user opened or closed. */
  private readonly unfolded = new Map<string, boolean>();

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
    this.setTitle(tr("tagsModal.title", { name: this.soundName }));
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
    this.onDone?.();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    new Setting(contentEl).setName(tr("detail.favorite")).addToggle((toggle) =>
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
      text: tr("tagsModal.bandHint"),
    });
    const current = this.plugin.getBandsForPath(this.path);
    const userBands = this.plugin.getUserBands();
    const active = this.plugin.getActiveBandForPath(this.path);
    const activeName =
      userBands.find((band) => band.id === active.id)?.name ??
      (isTagType(active.id) ? bandName(active.id) : active.id);
    contentEl.createEl("p", {
      cls: "setting-item-description",
      text: tr("tagsModal.active", { name: activeName }),
    });

    new Setting(contentEl)
      .setName(tr("band.default"))
      .setDesc(tr("tagsModal.defaultHint"))
      .addDropdown((dropdown) => {
        for (const type of TAG_TYPES)
          dropdown.addOption(type, bandName(type));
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
        text: tr("tagsModal.addBands"),
      });
      return;
    }
    new Setting(contentEl)
      .setName(tr("band.overwrite"))
      .setDesc(
        tr("tagsModal.overwriteHint"),
      )
      .addDropdown((dropdown) => {
        dropdown.addOption(NO_OVERWRITE, tr("common.none"));
        for (const band of userBands)
          dropdown.addOption(band.id, `${band.name} (${tr(`bandType.${band.type}`)})`);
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
        text: tr("tagsModal.noTag"),
      });
      return;
    }

    const ids = this.plugin.getTagIdsForPath(this.path);
    const tree = tags.some((tag) => tag.parentId);
    for (const fold of foldTags(tags, this.unfolded, ids)) {
      const { tag, depth } = fold;
      const row = new Setting(contentEl).setName(tag.name);
      if (tree) {
        const twisty = createTwisty(row.settingEl, fold, tag.name, () => {
          this.unfolded.set(tag.id, !fold.open);
          this.render();
          this.contentEl
            .querySelector<HTMLElement>(`[data-fold-id="${CSS.escape(tag.id)}"]`)
            ?.focus();
        });
        twisty.setAttribute("data-fold-id", tag.id);
        twisty.setAttribute("data-depth", String(depth));
        row.settingEl.prepend(twisty);
      }
      row.settingEl.addClass("bsb-tag-row");
      row.settingEl.setAttr("data-depth", String(depth));
      row.addToggle((toggle) => {
        // The indent is only visual: a screen reader hears the path instead.
        if (depth > 0)
          (
            toggle.toggleEl.querySelector("input") ?? toggle.toggleEl
          ).setAttribute("aria-label", tagPath(tags, tag.id));
        toggle.setValue(ids.includes(tag.id)).onChange((value) => {
          if (
            value === this.plugin.getTagIdsForPath(this.path).includes(tag.id)
          )
            return;
          const now = this.plugin.getTagIdsForPath(this.path);
          for (const above of tagLineage(tags, tag.id).slice(0, -1))
            this.unfolded.set(above.id, true);
          this.plugin.setTagIdsForPath(this.path, toggleTagId(now, tag.id));
        });
      });
    }
  }
}
