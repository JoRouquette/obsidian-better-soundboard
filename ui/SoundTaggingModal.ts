import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  buildTree,
  filterTree,
  treeFiles,
  type TreeFile,
} from "../util/libraryTree";
import { cleanSoundTagIds } from "../util/soundTags";
import { TagsModal } from "./sidebar/TagsModal";
import { bandName, tr, trn } from "../i18n";

const MAX_ROWS = 100;

/** A searchable list of the sounds, to give each one its tags. */
export class SoundTaggingModal extends Modal {
  private query = "";
  private listEl?: HTMLElement;

  constructor(
    app: App,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(tr("settings.tagSounds"));
    const { contentEl } = this;
    contentEl.empty();

    new Setting(contentEl).setName(tr("common.search")).addSearch((search) =>
      search.setPlaceholder(tr("tagging.searchPlaceholder")).onChange((value) => {
        this.query = value;
        this.renderList();
      }),
    );
    this.listEl = contentEl.createDiv();
    this.renderList();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private renderList(): void {
    const host = this.listEl;
    if (!host) return;
    host.empty();

    const tree = filterTree(buildTree(this.plugin.library, "asc"), this.query);
    const files = treeFiles(tree);
    if (files.length === 0) {
      host.createEl("p", {
        cls: "setting-item-description",
        text: tr("tagging.noMatch"),
      });
      return;
    }
    for (const file of files.slice(0, MAX_ROWS)) this.renderRow(host, file);
    if (files.length > MAX_ROWS) {
      host.createEl("p", {
        cls: "setting-item-description",
        text: trn("tagging.more", files.length - MAX_ROWS),
      });
    }
  }

  private renderRow(host: HTMLElement, file: TreeFile): void {
    const tags = this.plugin.getSoundTags();
    const ids = cleanSoundTagIds(this.plugin.getTagIdsForPath(file.path), tags);
    const names = ids.map(
      (id) => tags.find((tag) => tag.id === id)?.name ?? id,
    );
    const band = this.plugin.getActiveBandForPath(file.path);
    const activeName =
      this.plugin.getUserBands().find((candidate) => candidate.id === band.id)
        ?.name ?? bandName(band.type);
    const display = file.name.replace(/\.[^./]+$/, "");
    new Setting(host)
      .setName(display)
      .setDesc(
        names.length > 0
          ? tr("tagging.bandWithTags", { band: activeName, tags: names.join(", ") })
          : tr("tagging.bandNoTag", { band: activeName }),
      )
      .addButton((button) =>
        button.setButtonText(tr("settings.tags")).onClick(() => {
          new TagsModal(this.app, this.plugin, file.path, display, () =>
            this.renderList(),
          ).open();
        }),
      );
  }
}
