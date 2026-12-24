import { App, Modal, Notice } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import type { LibraryFile } from "../util/externalFiles";
import { VaultImagePickerModal } from "./VaultImagePickerModal";
import { tr, trn } from "../i18n";

type ButtonTargetKind = "sound" | "playlist";

interface TargetOption {
  value: string;
  label: string;
}

export class NoteButtonDesignerModal extends Modal {
  private readonly plugin: BetterSoundboardPlugin;
  private readonly onInsert: (markdown: string) => void;

  private targetKind: ButtonTargetKind = "sound";
  private selectedTrackIndices = new Set<number>();
  private imagePath = "";

  private categorySelect!: HTMLSelectElement;
  private targetKindSelect!: HTMLSelectElement;
  private targetSelect!: HTMLSelectElement;
  private labelInput!: HTMLInputElement;
  private exclusiveToggle!: HTMLInputElement;
  private imagePathInput!: HTMLInputElement;
  private imageSizeInput!: HTMLInputElement;
  private playlistTrackSection!: HTMLElement;
  private playlistTrackList!: HTMLElement;

  constructor(
    app: App,
    plugin: BetterSoundboardPlugin,
    onInsert: (markdown: string) => void,
  ) {
    super(app);
    this.plugin = plugin;
    this.onInsert = onInsert;
    this.titleEl.setText(tr("designer.title"));
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bsb-note-button-designer");

    const categories = this.plugin.library.topFolders;
    if (!categories.length) {
      contentEl.createEl("p", {
        text: tr("designer.noCategories"),
      });
      return;
    }

    const fields = contentEl.createDiv({
      cls: "bsb-note-button-designer-fields",
    });

    this.createTargetKindField(fields);
    this.createCategoryField(fields, categories);
    this.createTargetField(fields);
    this.createLabelField(fields);
    this.createExclusiveField(fields);
    this.createImageField(fields);
    this.createImageSizeField(fields);

    this.playlistTrackSection = contentEl.createDiv({
      cls: "bsb-note-button-designer-tracks",
    });
    this.playlistTrackSection.createEl("h3", {
      text: tr("editor.tracks"),
    });
    this.playlistTrackSection.createEl("p", {
      text: tr("designer.keepAll"),
      cls: "setting-item-description",
    });
    this.playlistTrackList = this.playlistTrackSection.createDiv({
      cls: "bsb-playlist-editor-list",
    });

    const actions = contentEl.createDiv({
      cls: "bsb-playlist-editor-actions",
    });

    const cancelButton = actions.createEl("button", {
      text: tr("common.cancel"),
      attr: { type: "button" },
    });
    cancelButton.onclick = () => this.close();

    const insertButton = actions.createEl("button", {
      cls: "mod-cta",
      text: tr("designer.insert"),
      attr: { type: "button" },
    });
    insertButton.onclick = () => this.insertButton();

    this.refreshTargetOptions();
  }

  onClose(): void {
    this.contentEl.removeClass("bsb-note-button-designer");
  }

  private createTargetKindField(parent: HTMLElement) {
    const field = this.createField(parent, tr("designer.buttonType"));
    this.targetKindSelect = field.createEl("select", {
      cls: "dropdown",
      attr: { "aria-label": tr("designer.buttonType") },
    });
    this.targetKindSelect.createEl("option", {
      value: "sound",
      text: tr("designer.singleSound"),
    });
    this.targetKindSelect.createEl("option", {
      value: "playlist",
      text: tr("designer.playlist"),
    });
    this.targetKindSelect.value = this.targetKind;

    this.targetKindSelect.onchange = () => {
      this.targetKind =
        this.targetKindSelect.value === "playlist" ? "playlist" : "sound";
      this.refreshTargetOptions();
    };
  }

  private createCategoryField(parent: HTMLElement, categories: string[]) {
    const field = this.createField(parent, tr("designer.category"));
    this.categorySelect = field.createEl("select", {
      cls: "dropdown",
      attr: { "aria-label": tr("designer.categoryAria") },
    });

    for (const category of categories) {
      this.categorySelect.createEl("option", {
        value: category,
        text: this.getCategoryLabel(category),
      });
    }

    this.categorySelect.onchange = () => {
      this.refreshTargetOptions();
    };
  }

  private createTargetField(parent: HTMLElement) {
    const field = this.createField(parent, tr("designer.target"));
    this.targetSelect = field.createEl("select", {
      cls: "dropdown",
      attr: { "aria-label": tr("designer.targetAria") },
    });

    this.targetSelect.onchange = () => {
      this.updateDefaultLabel();
      this.renderPlaylistTrackSelection();
    };
  }

  private createLabelField(parent: HTMLElement) {
    const field = this.createField(parent, tr("designer.label"));
    this.labelInput = field.createEl("input", {
      type: "text",
      placeholder: tr("designer.label"),
      attr: { "aria-label": tr("designer.label") },
    });
  }

  private createExclusiveField(parent: HTMLElement) {
    const field = this.createField(parent, tr("designer.behavior"));

    field.createSpan({
      cls: "bsb-note-button-designer-description",
    });

    const label = field.createEl("label", {
      cls: "bsb-note-button-designer-checkbox",
    });
    this.exclusiveToggle = label.createEl("input", {
      type: "checkbox",
			cls: "bsb-note-button-designer-checkbox-input",
      attr: {
        "aria-label": tr("designer.stopOthers"),
      },
    });

    label.createSpan({
      text: tr("designer.stopOthers"),
    });
  }

  private createImageField(parent: HTMLElement) {
    const field = this.createField(parent, tr("designer.image"));
    const controls = field.createDiv({
      cls: "bsb-playlist-editor-cover-controls",
    });

    this.imagePathInput = controls.createEl("input", {
      type: "text",
      attr: {
        readonly: "true",
        "aria-label": tr("designer.selectedImage"),
      },
    });
    this.updateImagePathInput();

    const chooseButton = controls.createEl("button", {
      text: tr("common.chooseVaultImage"),
      attr: { type: "button" },
    });
    chooseButton.onclick = () => {
      new VaultImagePickerModal(this.app, (file) => {
        this.imagePath = file.path;
        this.updateImagePathInput();
      }).open();
    };

    const clearButton = controls.createEl("button", {
      text: tr("common.clear"),
      attr: { type: "button" },
    });
    clearButton.onclick = () => {
      this.imagePath = "";
      this.updateImagePathInput();
    };
  }

  private createImageSizeField(parent: HTMLElement) {
    const field = this.createField(
      parent,
      tr("designer.imageSize"),
      "bsb-note-button-designer-image-size",
    );
    field.createSpan({
      cls: "bsb-note-button-designer-description",
      text: tr("designer.imageSizeDesc"),
    });

    this.imageSizeInput = field.createEl("input", {
      type: "number",
      attr: {
        min: "8",
        max: "512",
        step: "1",
        "aria-label": tr("designer.imageSizeAria"),
      },
      placeholder: tr("designer.globalSize"),
    });
  }

  private createField(
    parent: HTMLElement,
    label: string,
    className = "",
  ): HTMLElement {
    const field = parent.createDiv({
      cls: `bsb-playlist-editor-field ${className}`.trim(),
    });
    field.createSpan({ text: label });
    return field;
  }

  private refreshTargetOptions() {
    const options = this.getTargetOptions();
    this.targetSelect.empty();

    for (const option of options) {
      this.targetSelect.createEl("option", {
        value: option.value,
        text: option.label,
      });
    }

    if (!options.length) {
      this.targetSelect.createEl("option", {
        value: "",
        text:
          this.targetKind === "sound"
            ? tr("designer.noSounds")
            : tr("designer.noPlaylists"),
      });
      this.targetSelect.disabled = true;
    } else {
      this.targetSelect.disabled = false;
      this.targetSelect.value = options[0].value;
    }

    this.updateDefaultLabel();
    this.renderPlaylistTrackSelection();
  }

  private getTargetOptions(): TargetOption[] {
    const category = this.categorySelect.value;

    if (this.targetKind === "playlist") {
      const content = this.plugin.library.byFolder[category];
      if (!content) return [];

      return content.playlists.map((playlist) => ({
        value: playlist.path,
        label: trn("designer.playlistOption", playlist.tracks.length, { name: playlist.name }),
      }));
    }

    return this.plugin
      .getAllAudioFiles()
      .filter(
        (file) =>
          file.path === category || file.path.startsWith(`${category}/`),
      )
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((file) => ({
        value: file.path,
        label: this.getFileLabel(file, category),
      }));
  }

  private getFileLabel(file: LibraryFile, category: string): string {
    const relative = file.path
      .slice(category.length)
      .replace(/^\/+/, "");

    return relative ? `${file.basename} — ${relative}` : file.basename;
  }

  private getCategoryLabel(category: string): string {
    const root = this.plugin.library.rootFolder;

    if (root && category.startsWith(`${root}/`)) {
      return category.slice(root.length + 1);
    }

    return category;
  }

  private updateDefaultLabel() {
    const targetPath = this.targetSelect.value;
    if (!targetPath) {
      this.labelInput.value = "";
      return;
    }

    if (this.targetKind === "playlist") {
      this.labelInput.value =
        this.plugin.findPlaylistByPath(targetPath)?.name ?? targetPath;
      return;
    }

    this.labelInput.value =
      this.plugin.findLibraryFileByPath(targetPath)?.basename ??
      targetPath.split("/").pop() ??
      targetPath;
  }

  private renderPlaylistTrackSelection() {
    if (!this.playlistTrackSection || !this.playlistTrackList) return;

    const isPlaylist = this.targetKind === "playlist";
    this.playlistTrackSection.toggleClass("is-hidden", !isPlaylist);

    if (!isPlaylist) {
      this.selectedTrackIndices.clear();
      return;
    }

    const playlist = this.plugin.findPlaylistByPath(this.targetSelect.value);
    this.playlistTrackList.empty();
    this.selectedTrackIndices.clear();

    if (!playlist || !playlist.tracks.length) {
      this.playlistTrackList.createDiv({
        cls: "bsb-playlist-editor-empty",
        text: tr("designer.noPlayable"),
      });
      return;
    }

    playlist.tracks.forEach((track, index) => {
      this.selectedTrackIndices.add(index);

      const row = this.playlistTrackList.createEl("label", {
        cls: "bsb-note-button-track-checkbox",
      });
      const checkbox = row.createEl("input", {
        type: "checkbox",
      });
      checkbox.checked = true;
      checkbox.setAttr(
        "aria-label",
        tr("designer.includeTrack", { index: index + 1, name: track.basename }),
      );

      row.createSpan({
        text: `${index + 1}. ${track.basename}`,
        title: track.path,
      });

      checkbox.onchange = () => {
        if (checkbox.checked) {
          this.selectedTrackIndices.add(index);
        } else {
          this.selectedTrackIndices.delete(index);
        }
      };
    });
  }

  private updateImagePathInput() {
    if (!this.imagePathInput) return;
    this.imagePathInput.value = this.imagePath;
    this.imagePathInput.placeholder = tr("designer.noImage");
    this.imagePathInput.title = this.imagePath;
  }

  private insertButton() {
    const targetPath = this.targetSelect.value.trim();
    if (!targetPath) {
      new Notice(tr("designer.chooseFirst"));
      return;
    }

    const label = this.labelInput.value.trim();
    if (!label) {
      new Notice(tr("designer.enterLabel"));
      return;
    }

    const imageSize = this.parseImageSize();
    if (imageSize === null) return;

    let targetWithSelection = targetPath;

    if (this.targetKind === "playlist") {
      const playlist = this.plugin.findPlaylistByPath(targetPath);
      if (!playlist || !playlist.tracks.length) {
        new Notice(tr("designer.selectedNoPlayable"));
        return;
      }

      const selected = [...this.selectedTrackIndices].sort((a, b) => a - b);
      if (!selected.length) {
        new Notice(tr("designer.selectTrack"));
        return;
      }

      const selectionSpec = this.createTrackSelectionSpec(
        selected,
        playlist.tracks.length,
      );

      if (selectionSpec) {
        targetWithSelection += `#${selectionSpec}`;
      }
    }

    const scheme =
      this.targetKind === "sound"
        ? this.exclusiveToggle.checked
          ? "bsb-exclusive-sound"
          : "bsb-sound"
        : this.exclusiveToggle.checked
          ? "bsb-exclusive-playlist"
          : "bsb-playlist";

    const title = this.createPresentationTitle(imageSize);
    const escapedLabel = label.replace(/([\\\]])/g, "\\$1");
    const markdown = `[${escapedLabel}](${scheme}:${targetWithSelection}${title})`;

    this.onInsert(markdown);
    this.close();
  }

  private parseImageSize(): number | undefined | null {
    const raw = this.imageSizeInput.value.trim();
    if (!raw) return undefined;

    const value = Number(raw);
    if (!Number.isInteger(value) || value < 8 || value > 512) {
      new Notice(tr("designer.sizeRange"));
      return null;
    }

    if (!this.imagePath) {
      new Notice(tr("designer.imageFirst"));
      return null;
    }

    return value;
  }

  private createPresentationTitle(imageSize: number | undefined): string {
    if (!this.imagePath) return "";

    const presentation = imageSize
      ? `${this.imagePath} | ${imageSize}`
      : this.imagePath;

    return ` "${presentation.replace(/"/g, '\\"')}"`;
  }

  /**
   * Creates compact note syntax from checkbox selections:
   * [0, 2, 3, 4, 7] -> "1,3-5,8"
   *
   * No fragment is generated for a full selection, because an omitted range
   * already means "play the complete playlist".
   */
  private createTrackSelectionSpec(
    selectedIndices: number[],
    trackCount: number,
  ): string | undefined {
    if (selectedIndices.length === trackCount) {
      return undefined;
    }

    const parts: string[] = [];
    let start = selectedIndices[0];
    let previous = start;

    const pushRange = () => {
      if (start === previous) {
        parts.push(String(start + 1));
      } else {
        parts.push(`${start + 1}-${previous + 1}`);
      }
    };

    for (let index = 1; index < selectedIndices.length; index++) {
      const current = selectedIndices[index];

      if (current === previous + 1) {
        previous = current;
        continue;
      }

      pushRange();
      start = current;
      previous = current;
    }

    pushRange();
    return parts.join(",");
  }
}