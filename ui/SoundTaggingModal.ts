import { Modal, Setting, type App } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import {
  buildTree,
  filterTree,
  treeFiles,
  type TreeFile,
} from "../util/libraryTree";
import { cleanSoundTagIds } from "../util/soundTags";
import { DEFAULT_BAND_NAMES } from "../util/bands";
import { TagsModal } from "./sidebar/TagsModal";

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
    this.setTitle("Tag the sounds");
    const { contentEl } = this;
    contentEl.empty();

    new Setting(contentEl).setName("Search").addSearch((search) =>
      search.setPlaceholder("Sound or folder").onChange((value) => {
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
        text: "No matching sound.",
      });
      return;
    }
    for (const file of files.slice(0, MAX_ROWS)) this.renderRow(host, file);
    if (files.length > MAX_ROWS) {
      host.createEl("p", {
        cls: "setting-item-description",
        text: `${files.length - MAX_ROWS} more sounds: refine the search.`,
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
    const bandName =
      this.plugin.getUserBands().find((candidate) => candidate.id === band.id)
        ?.name ?? DEFAULT_BAND_NAMES[band.type];
    const display = file.name.replace(/\.[^./]+$/, "");
    new Setting(host)
      .setName(display)
      .setDesc(
        names.length > 0
          ? `${bandName} band. Tags: ${names.join(", ")}`
          : `${bandName} band. No tag`,
      )
      .addButton((button) =>
        button.setButtonText("Tags").onClick(() => {
          new TagsModal(this.app, this.plugin, file.path, display, () =>
            this.renderList(),
          ).open();
        }),
      );
  }
}
