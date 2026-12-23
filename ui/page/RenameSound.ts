import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { TreeFile } from "../../util/libraryTree";
import {
  BUSY_MESSAGE,
  validateSoundName,
  type NameContext,
  type NoteHit,
} from "../../util/renameSound";
import type IsolatedPlayer from "./IsolatedPlayer";

let nextRename = 0;

export interface RenameHooks {
  /** The file has a new path: the page selects it as soon as the library lists it. */
  renamed(oldPath: string, newPath: string): void;
  /** The panel is done with the sound: the focus goes back to its row. */
  closed(path: string): void;
}

type Step = "closed" | "editing" | "working" | "confirm" | "done";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The rename panel of the page. It asks for the new name, checks it with the
 * name rules, renames through the plugin, then offers to update the note
 * buttons that still point to the old name. It lives outside the details of
 * the sound, because the library redraws while the notes are being searched.
 */
export default class RenameSound extends Component {
  private step: Step = "closed";
  private file: TreeFile | undefined;
  private context: NameContext | undefined;
  private currentPath = "";
  private hits: NoteHit[] = [];
  private lines: string[] = [];
  private alive = true;
  private readonly id = `bsb-pg-rename-${nextRename++}`;
  private root: HTMLElement | undefined;
  private heading: HTMLElement | undefined;
  private form: HTMLFormElement | undefined;
  private input: HTMLInputElement | undefined;
  private extension: HTMLElement | undefined;
  private submit: HTMLButtonElement | undefined;
  private cancel: HTMLButtonElement | undefined;
  private error: HTMLElement | undefined;
  private status: HTMLElement | undefined;
  private confirm: HTMLElement | undefined;
  private confirmText: HTMLElement | undefined;
  private update: HTMLButtonElement | undefined;
  private keep: HTMLButtonElement | undefined;
  private dismiss: HTMLButtonElement | undefined;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
    private readonly player: IsolatedPlayer,
    private readonly hooks: RenameHooks,
  ) {
    super();
  }

  onload(): void {
    const root = this.host.createDiv({
      cls: "bsb-pg-rename",
      attr: {
        role: "group",
        "aria-labelledby": `${this.id}-title`,
        tabindex: "-1",
      },
    });
    root.hidden = true;
    this.root = root;
    this.heading = root.createEl("h3", {
      cls: "bsb-pg-rename-title",
      attr: { id: `${this.id}-title` },
    });

    const form = root.createEl("form", { cls: "bsb-pg-rename-form" });
    this.form = form;
    const field = form.createEl("label", { cls: "bsb-pg-lib-field" });
    field.createSpan({ text: "New name" });
    const row = field.createDiv({ cls: "bsb-pg-rename-row" });
    this.input = row.createEl("input", {
      type: "text",
      attr: {
        "aria-describedby": `${this.id}-ext ${this.id}-error`,
        autocomplete: "off",
        spellcheck: "false",
      },
    });
    this.extension = row.createSpan({
      cls: "bsb-pg-rename-ext",
      attr: { id: `${this.id}-ext` },
    });
    const buttons = form.createDiv({ cls: "bsb-pg-rename-buttons" });
    this.submit = buttons.createEl("button", {
      text: "Rename",
      attr: { type: "submit" },
    });
    this.cancel = buttons.createEl("button", {
      text: "Cancel",
      attr: { type: "button" },
    });

    this.error = root.createDiv({
      cls: "bsb-pg-rename-error",
      attr: { role: "alert", id: `${this.id}-error` },
    });
    this.status = root.createDiv({
      cls: "bsb-pg-rename-status",
      attr: { role: "status" },
    });

    this.confirm = root.createDiv({ cls: "bsb-pg-rename-confirm" });
    this.confirmText = this.confirm.createEl("p", {
      attr: { id: `${this.id}-confirm` },
    });
    const confirmButtons = this.confirm.createDiv({
      cls: "bsb-pg-rename-buttons",
    });
    this.update = confirmButtons.createEl("button", {
      cls: "mod-cta",
      attr: { type: "button" },
    });
    this.keep = confirmButtons.createEl("button", {
      text: "Keep notes as they are",
      attr: { type: "button" },
    });
    this.update.setAttr("aria-describedby", `${this.id}-confirm`);
    this.keep.setAttr("aria-describedby", `${this.id}-confirm`);
    this.dismiss = root.createEl("button", {
      cls: "bsb-pg-rename-dismiss",
      text: "Dismiss",
      attr: { type: "button" },
    });

    this.registerDomEvent(form, "submit", (event: SubmitEvent) => {
      event.preventDefault();
      void this.submitName();
    });
    this.registerDomEvent(this.cancel, "click", () => this.cancelEdit());
    this.registerDomEvent(this.update, "click", () => void this.updateNotes());
    this.registerDomEvent(this.keep, "click", () => this.keepNotes());
    this.registerDomEvent(this.dismiss, "click", () => this.close());
    this.registerDomEvent(root, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.step === "editing") this.cancelEdit();
      else if (this.step === "confirm") this.keepNotes();
      else if (this.step === "done") this.close();
    });
    this.show("closed");
  }

  onunload(): void {
    this.alive = false;
  }

  /** Opens the panel on a sound, or says why it cannot be renamed. */
  open(file: TreeFile): void {
    if (this.step === "working" || this.step === "confirm") return;
    const blocker = this.plugin.getRenameBlocker(file.path);
    const context = this.plugin.getRenameContext(file.path);
    if (blocker !== null || !context) {
      this.file = file;
      this.currentPath = file.path;
      this.lines = [blocker ?? "This sound cannot be renamed here."];
      this.heading?.setText(`Rename ${file.name}`);
      this.show("done");
      return;
    }
    this.file = file;
    this.context = context;
    this.currentPath = file.path;
    this.hits = [];
    this.lines = [];
    this.heading?.setText(`Rename ${file.name}`);
    const dot = file.name.lastIndexOf(".");
    this.extension?.setText(dot >= 0 ? file.name.slice(dot) : "");
    if (this.input) {
      this.input.value = dot >= 0 ? file.name.slice(0, dot) : file.name;
    }
    this.show("editing");
    this.input?.focus();
    this.input?.select();
  }

  private show(step: Step): void {
    this.step = step;
    const editing = step === "editing" || step === "working";
    if (this.root) this.root.hidden = step === "closed";
    if (this.form) this.form.hidden = !editing;
    if (this.confirm) this.confirm.hidden = step !== "confirm";
    if (this.dismiss) this.dismiss.hidden = step !== "done";
    const busy = step === "working";
    // A disabled control drops the focus: keep it on the panel meanwhile.
    if (busy && this.root?.contains(this.root.doc.activeElement)) {
      this.root.focus();
    }
    if (this.input) this.input.disabled = busy;
    if (this.submit) this.submit.disabled = busy;
    if (this.cancel) this.cancel.disabled = busy;
    if (step !== "editing") this.setError("");
    if (step === "done") {
      this.setStatus(this.lines);
    } else if (step === "closed") {
      this.setStatus([]);
    }
  }

  private setError(message: string): void {
    const input = this.input;
    if (this.error && this.error.textContent !== message) {
      this.error.setText(message);
    }
    if (!input) return;
    if (message === "") input.removeAttribute("aria-invalid");
    else input.setAttr("aria-invalid", "true");
  }

  private setStatus(lines: readonly string[]): void {
    const status = this.status;
    if (!status) return;
    status.empty();
    for (const line of lines) status.createEl("p", { text: line });
  }

  private cancelEdit(): void {
    const path = this.currentPath;
    this.close(false);
    this.hooks.closed(path);
  }

  /** Hides the panel; the focus goes back to the row unless the caller does it. */
  private close(returnFocus = true): void {
    const path = this.currentPath;
    this.show("closed");
    if (returnFocus) this.hooks.closed(path);
  }

  private async submitName(): Promise<void> {
    const file = this.file;
    const context = this.context;
    const input = this.input;
    if (this.step !== "editing" || !file || !context || !input) return;
    const verdict = validateSoundName(input.value, context);
    if (verdict.kind === "unchanged") {
      this.cancelEdit();
      return;
    }
    if (verdict.kind === "refused") {
      this.setError(verdict.message);
      input.focus();
      return;
    }
    this.setError("");
    this.show("working");
    this.setStatus(["Renaming\u2026"]);
    const oldPath = file.path;
    let outcome: Awaited<ReturnType<typeof this.plugin.renameSoundFile>>;
    try {
      outcome = await this.plugin.renameSoundFile(
        oldPath,
        verdict.newPath,
        this.player.getState(),
      );
    } catch (error) {
      outcome = {
        status: "failed",
        message: error instanceof Error ? error.message : String(error),
      };
    }
    if (!this.alive) return;
    if (outcome.status !== "renamed") {
      this.show("editing");
      this.setStatus([]);
      this.setError(
        outcome.status === "busy"
          ? BUSY_MESSAGE
          : `Could not rename: ${outcome.message}`,
      );
      input.focus();
      return;
    }
    this.currentPath = outcome.newPath;
    this.lines = [`Renamed to ${verdict.newName}.`];
    if (outcome.persistFailed) {
      this.lines.push(
        "The sound was renamed, but its settings could not be saved. They are saved again with the next change.",
      );
    }
    if (outcome.playlists.length > 0) {
      this.lines.push(
        `These JSON playlists still name the old file and must be edited by hand: ${outcome.playlists.join(", ")}.`,
      );
    }
    this.hooks.renamed(oldPath, outcome.newPath);
    await this.searchNotes(oldPath);
  }

  private async searchNotes(oldPath: string): Promise<void> {
    this.setStatus(["Searching notes\u2026"]);
    try {
      const found = await this.plugin.findNotesLinkingSound(oldPath);
      if (!this.alive) return;
      this.hits = found.hits;
      if (found.unreadable > 0) {
        this.lines.push(
          `${plural(found.unreadable, "note", "notes")} could not be read, their buttons were not checked.`,
        );
      }
    } catch {
      if (!this.alive) return;
      this.hits = [];
      this.lines.push("The notes could not be searched.");
    }
    if (this.hits.length === 0) {
      this.finish();
      return;
    }
    const buttons = this.hits.reduce((sum, hit) => sum + hit.count, 0);
    const notes = plural(this.hits.length, "note", "notes");
    this.confirmText?.setText(
      `${plural(buttons, "button", "buttons")} in ${notes} still point to the old name.`,
    );
    this.update?.setText(`Update ${notes}`);
    this.show("confirm");
    this.setStatus(this.lines);
    this.update?.focus();
  }

  private async updateNotes(): Promise<void> {
    if (this.step !== "confirm") return;
    const oldPath = this.file?.path ?? "";
    this.show("working");
    this.setStatus(["Updating notes\u2026"]);
    const result = await this.plugin.updateSoundNoteLinks(
      this.hits,
      oldPath,
      this.currentPath,
    );
    if (!this.alive) return;
    this.lines.push(`${plural(result.updated, "note", "notes")} updated.`);
    if (result.failed.length > 0) {
      this.lines.push(
        `${plural(result.failed.length, "note", "notes")} could not be updated: ${result.failed.join(", ")}.`,
      );
    }
    this.finish();
  }

  private keepNotes(): void {
    if (this.step !== "confirm") return;
    this.lines.push("The notes were not changed.");
    this.finish();
  }

  private finish(): void {
    this.show("done");
    this.hooks.closed(this.currentPath);
  }
}
