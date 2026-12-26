import { AbstractInputSuggest, type App } from 'obsidian';

const MAX_SUGGESTIONS = 50;

/** Suggests the folders of the vault under a text field. Choosing one fills the field and tells the caller. */
export default class FolderSuggest extends AbstractInputSuggest<string> {
  constructor(
    app: App,
    inputEl: HTMLInputElement,
    private readonly onChoose: (path: string) => void,
  ) {
    super(app, inputEl);
  }

  protected getSuggestions(query: string): string[] {
    const needle = query.trim().toLowerCase();
    return this.app.vault
      .getAllFolders(false)
      .map((folder) => folder.path)
      .filter((path) => path.toLowerCase().includes(needle))
      .sort((a, b) => a.localeCompare(b))
      .slice(0, MAX_SUGGESTIONS);
  }

  renderSuggestion(path: string, el: HTMLElement): void {
    el.setText(path);
  }

  override selectSuggestion(path: string): void {
    this.setValue(path);
    this.close();
    this.onChoose(path);
  }
}
