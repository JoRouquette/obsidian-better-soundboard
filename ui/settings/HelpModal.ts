import { Modal, type App } from "obsidian";
import type { CheckedKey } from "../../util/settingsValidation";
import { FIELD_NOTES } from "./settingNotes";

const SECTIONS: { title: string; keys: CheckedKey[] }[] = [
  {
    title: "Library",
    keys: ["externalSoundFolderPath", "rootFolder", "folders", "extensions"],
  },
  {
    title: "Playback",
    keys: ["defaultFadeInMs", "defaultFadeOutMs", "stopAllFadeOutMs"],
  },
  { title: "Thumbnails", keys: ["thumbnailFolderPath"] },
];

/** Explains each free field with its rule and an example. Opened from the Help button of the settings. */
export default class HelpModal extends Modal {
  constructor(app: App) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Settings help");
    const { contentEl } = this;
    contentEl.createEl("p", {
      text: "A field is checked when you leave it or press Enter. A value that is not accepted is not saved: it stays in the field so that you can correct it, and the reason is shown under the field. Escape gives the saved value back. The Restore button of each field puts back the value the plugin starts with.",
    });
    const nav = contentEl.createEl("nav", {
      attr: { "aria-label": "Contents of the help" },
    });
    const list = nav.createEl("ul");
    const targets: HTMLElement[] = [];
    for (const section of SECTIONS) {
      const heading = contentEl.createEl("h3", {
        text: section.title,
        attr: { tabindex: "-1" },
      });
      targets.push(heading);
      const item = list.createEl("li");
      const link = item.createEl("button", {
        text: section.title,
        attr: { type: "button" },
      });
      link.addEventListener("click", () => {
        heading.scrollIntoView({ block: "start" });
        heading.focus();
      });
      for (const key of section.keys) {
        const note = FIELD_NOTES[key];
        const entry = contentEl.createDiv({ cls: "bsb-help-entry" });
        entry.createEl("h4", { text: note.name });
        entry.createEl("p", { text: note.desc });
        entry.createEl("p", { text: `Rule: ${note.rule}` });
        const example = entry.createEl("p", { text: "Example: " });
        example.createEl("code", { text: note.example });
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
