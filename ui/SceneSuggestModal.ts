import { SuggestModal, type App } from "obsidian";
import type { Scene } from "../util/collections";

/** Picks a scene to launch from the command palette. */
export class SceneSuggestModal extends SuggestModal<Scene> {
  constructor(
    app: App,
    private readonly scenes: readonly Scene[],
    private readonly onChoose: (scene: Scene) => void,
  ) {
    super(app);
    this.setPlaceholder("Scene to launch");
  }

  getSuggestions(query: string): Scene[] {
    const needle = query.trim().toLowerCase();
    return this.scenes.filter((scene) => scene.name.toLowerCase().includes(needle));
  }

  renderSuggestion(scene: Scene, el: HTMLElement): void {
    el.setText(scene.name);
    el.createEl("small", {
      text: ` ${scene.paths.length} ${scene.paths.length === 1 ? "sound" : "sounds"}`,
    });
  }

  onChooseSuggestion(scene: Scene): void {
    this.onChoose(scene);
  }
}