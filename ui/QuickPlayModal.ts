import { App, FuzzySuggestModal } from "obsidian";
import type BetterSoundboardPlugin from "../main";
import type { LibraryFile } from "../util/externalFiles";
import { tr } from "../i18n";

export interface QuickPlayItem {
  file: LibraryFile;
  label: string;
  context: string;
}

export class QuickPlayModal extends FuzzySuggestModal<QuickPlayItem> {
  private plugin: BetterSoundboardPlugin;
  private items: QuickPlayItem[];

  constructor(
    app: App,
    plugin: BetterSoundboardPlugin,
    items: QuickPlayItem[],
  ) {
    super(app);
    this.plugin = plugin;
    this.items = items;
    this.setPlaceholder(tr("quickPlay.placeholder"));
  }

  getItems(): QuickPlayItem[] {
    return this.items;
  }

  getItemText(item: QuickPlayItem): string {
    if (item.context && item.context !== "(root)") {
      return `${item.label} — ${item.context}`;
    }
    return item.label;
  }

  onChooseItem(item: QuickPlayItem): void {
    void this.plugin.playFromQuickPicker(item.file);
  }
}