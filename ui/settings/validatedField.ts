import { Platform, TFolder, type Setting } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import { assertExternalDirectory } from "../../util/externalFiles";
import {
  fieldIsActive,
  parseFolderList,
  validateExternalPath,
  validateExtensions,
  validateFadeMs,
  validateVaultFolder,
  type CheckedKey,
  type FieldCheck,
} from "../../util/settingsValidation";
import FolderSuggest from "./FolderSuggest";
import { FIELD_NOTES } from "./settingNotes";

export type FieldValue = string | number | string[];

interface FieldSpec {
  placeholder: string;
  /** The text a field shows for a saved value. */
  toText: (value: FieldValue) => string;
  check: (
    raw: string,
    folderExists: (path: string) => boolean,
  ) => FieldCheck<FieldValue>;
  /** A second look that needs the disk. Gives the reason to refuse, or null. */
  probe?: (value: FieldValue) => Promise<string | null>;
  suggestFolders?: boolean;
  numeric?: boolean;
  /** How the library follows a change: soon (debounced), or right now. */
  rescan?: "soon" | "now";
}

const fade = (placeholder: string): FieldSpec => ({
  placeholder,
  numeric: true,
  toText: (value) => String(value),
  check: (raw) => validateFadeMs(raw),
});

const listText = (value: FieldValue): string =>
  Array.isArray(value) ? value.join(", ") : String(value);

const FIELD_SPECS: Record<CheckedKey, FieldSpec> = {
  defaultFadeInMs: fade("3000"),
  defaultFadeOutMs: fade("3000"),
  stopAllFadeOutMs: fade("400"),
  extensions: {
    placeholder: "mp3, ogg, wav",
    toText: listText,
    check: (raw) => validateExtensions(raw),
    rescan: "soon",
  },
  folders: {
    placeholder: "TTRPG Sounds",
    toText: listText,
    check: (raw) => parseFolderList(raw),
    rescan: "soon",
  },
  rootFolder: {
    placeholder: "Soundbar",
    toText: listText,
    check: (raw, exists) => validateVaultFolder(raw, exists, true),
    suggestFolders: true,
    rescan: "soon",
  },
  thumbnailFolderPath: {
    placeholder: "Soundbar/_thumbnails",
    toText: listText,
    check: (raw, exists) => validateVaultFolder(raw, exists, true),
    suggestFolders: true,
    rescan: "now",
  },
  externalSoundFolderPath: {
    placeholder: "D:\\TTRPG Audio",
    toText: listText,
    check: (raw) => validateExternalPath(raw),
    probe: async (value) => {
      const path = String(value);
      if (path === "") return null;
      try {
        await assertExternalDirectory(path);
        return null;
      } catch {
        return "This folder cannot be read. Check that it exists and that you may open it.";
      }
    },
    rescan: "soon",
  },
};

let uniqueId = 0;

/**
 * A text field for one of the free settings, shared by both renderings of the settings tab.
 * The value is checked when the user leaves the field or presses Enter. A value that is not
 * accepted is never saved: the field shows the saved value again and says why. A value that was
 * already saved and is not valid is shown with its reason and left as it is.
 */
export function addValidatedField(
  setting: Setting,
  plugin: BetterSoundboardPlugin,
  key: CheckedKey,
  defaultValue: FieldValue,
): void {
  const spec = FIELD_SPECS[key];
  const note = FIELD_NOTES[key];
  const messageId = `bsb-field-msg-${key}-${uniqueId++}`;
  const descId = `-desc`;
  setting.descEl.setAttr("id", descId);
  const message = setting.infoEl.createDiv({
    cls: "bsb-field-msg",
    attr: { id: messageId, role: "status" },
  });
  let input: HTMLInputElement | null = null;

  const saved = (): FieldValue =>
    (plugin.settings as unknown as Record<string, FieldValue>)[key];
  const savedText = (): string => spec.toText(saved());
  const folderExists = (path: string): boolean =>
    plugin.app.vault.getAbstractFileByPath(path) instanceof TFolder;

  /** Says why a value is not accepted. `announce` makes a screen reader read it now. */
  const show = (text: string, announce = false): void => {
    message.setAttr("role", announce ? "alert" : "status");
    message.setText(text === "" ? "" : `: ${text}`);
    message.toggleClass("is-visible", text !== "");
    input?.setAttr("aria-invalid", text === "" ? "false" : "true");
  };

  const storedProblem = (): string => {
    const active = fieldIsActive(key, {
      soundLibraryLocation: plugin.settings.soundLibraryLocation,
      thumbnailFolderEnabled: plugin.settings.thumbnailFolderEnabled,
    });
    if (!active) return "";
    const check = spec.check(savedText(), folderExists);
    return check.ok ? "" : `The saved value is not accepted. ${check.message}`;
  };

  const sameValue = (a: FieldValue, b: FieldValue): boolean =>
    Array.isArray(a) && Array.isArray(b)
      ? a.length === b.length && a.every((item, index) => item === b[index])
      : a === b;

  /** Saves a value. On a failure the previous value is put back and false is returned. */
  const store = async (value: FieldValue): Promise<boolean> => {
    const settings = plugin.settings as unknown as Record<string, FieldValue>;
    const previous = settings[key];
    settings[key] = Array.isArray(value) ? [...value] : value;
    try {
      await plugin.saveSettings();
    } catch {
      settings[key] = previous;
      return false;
    }
    if (spec.rescan === "soon") plugin.requestRescan();
    if (spec.rescan === "now") {
      void plugin.rescan();
      plugin.refreshViews();
    }
    return true;
  };

  /** The typed text stays in the field so that it can be corrected; it is not saved. */
  const refuse = (reason: string): void => {
    show(reason, true);
  };

  const commit = async (): Promise<void> => {
    if (input === null) return;
    const raw = input.value;
    if (raw === savedText()) {
      show(storedProblem());
      return;
    }
    const blocker = plugin.getWriteBlocker();
    if (blocker !== null) {
      refuse(blocker);
      return;
    }
    const checked = spec.check(raw, folderExists);
    if (!checked.ok) {
      refuse(checked.message);
      return;
    }
    if (sameValue(checked.value, saved())) {
      input.value = savedText();
      show(storedProblem());
      return;
    }
    const active = fieldIsActive(key, {
      soundLibraryLocation: plugin.settings.soundLibraryLocation,
      thumbnailFolderEnabled: plugin.settings.thumbnailFolderEnabled,
    });
    const reason =
      spec.probe && active ? await spec.probe(checked.value) : null;
    if (reason !== null) {
      refuse(reason);
      return;
    }
    if (!(await store(checked.value))) {
      refuse("The change could not be saved. The saved value is kept.");
      return;
    }
    input.value = savedText();
    show("");
  };

  const restoreDefault = async (): Promise<void> => {
    const blocker = plugin.getWriteBlocker();
    if (blocker !== null) {
      refuse(blocker);
      return;
    }
    if (!(await store(defaultValue))) {
      refuse("The default could not be saved. The saved value is kept.");
      return;
    }
    if (input !== null) input.value = savedText();
    show(storedProblem());
  };

  // One change at a time, in the order they were made: a slow check of an earlier value
  // can never overwrite a later one.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (task: () => Promise<void>): void => {
    queue = queue.then(task, task);
  };
  setting.addText((text) => {
    input = text.inputEl;
    text.setPlaceholder(spec.placeholder).setValue(savedText());
    input.setAttr("aria-label", note.name);
    input.setAttr("aria-describedby", ` ${messageId}`);
    input.setAttr("spellcheck", "false");
    input.setAttr("autocapitalize", "off");
    input.setAttr("autocomplete", "off");
    if (spec.numeric) input.setAttr("inputmode", "numeric");
    // Escape gives the saved value back; the settings stay open.
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || input === null) return;
      if (input.value === savedText()) return;
      event.stopPropagation();
      event.preventDefault();
      input.value = savedText();
      show(storedProblem());
    });
    input.addEventListener("change", () => {
      enqueue(commit);
    });
    if (spec.suggestFolders) {
      new FolderSuggest(plugin.app, input, () => {
        enqueue(commit);
      });
    }
  });

  const restoreLabel = `Restore the default of ${note.name} (${spec.toText(defaultValue) || "empty"})`;
  setting.addExtraButton((button) => {
    button
      .setIcon("rotate-ccw")
      .setTooltip(restoreLabel)
      .onClick(() => {
        enqueue(restoreDefault);
      });
    button.extraSettingsEl.setAttr("aria-label", restoreLabel);
    button.extraSettingsEl.setAttr("role", "button");
    button.extraSettingsEl.setAttr("tabindex", "0");
    button.extraSettingsEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        enqueue(restoreDefault);
      }
    });
  });

  if (key === "externalSoundFolderPath" && !Platform.isDesktopApp) {
    setting.setDisabled(true);
  }
  show(storedProblem());
}
