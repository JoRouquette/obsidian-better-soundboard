import { SuggestModal, type App } from "obsidian";
import type { LibraryFile } from "../../util/externalFiles";
import {
  MAX_PICKER_ROWS,
  pickerSounds,
  soundFolder,
  soundName,
} from "../../util/sceneEdit";

export interface SceneSoundPickerOptions {
  placeholder: string;
  /** Sounds the scene holds already: they are not offered. */
  exclude: readonly string[];
  onPick: (path: string) => void;
  /** Called when the window closes, chosen or not. */
  onDone: () => void;
}

/** A window to search the library and choose one sound, for a scene. */
export default class SceneSoundPicker extends SuggestModal<LibraryFile> {
  private readonly note: HTMLElement;

  constructor(
    app: App,
    private readonly files: readonly LibraryFile[],
    private readonly options: SceneSoundPickerOptions,
  ) {
    super(app);
    this.setPlaceholder(options.placeholder);
    this.emptyStateText = "No sound matches. Change the search.";
    this.setInstructions([
      { command: "↑↓", purpose: "to move" },
      { command: "↵", purpose: "to choose" },
      { command: "esc", purpose: "to close" },
    ]);
    this.note = createDiv({
      cls: "bsb-pg-picker-note",
      attr: { role: "status" },
    });
    this.resultContainerEl.before(this.note);
  }

  getSuggestions(query: string): LibraryFile[] {
    const { items, total } = pickerSounds(
      this.files,
      query,
      this.options.exclude,
      MAX_PICKER_ROWS,
    );
    this.note.setText(
      total > items.length
        ? `Showing the first ${items.length} of ${total} sounds: narrow the search to see the others.`
        : `${total} ${total === 1 ? "sound" : "sounds"}`,
    );
    return items;
  }

  renderSuggestion(file: LibraryFile, el: HTMLElement): void {
    el.createDiv({ text: soundName(file.path) });
    const folder = soundFolder(file.path);
    if (folder !== "")
      el.createDiv({ cls: "bsb-pg-picker-folder", text: folder });
  }

  onChooseSuggestion(file: LibraryFile): void {
    this.options.onPick(file.path);
  }

  onClose(): void {
    super.onClose();
    this.options.onDone();
  }
}
