import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import {
  DEFAULT_BAND_NAMES,
  addBand,
  removeBand,
  renameBand,
  setBandType,
} from "../../util/bands";
import {
  MAX_NAME_LENGTH,
  TAG_TYPES,
  addTag,
  isTagType,
  removeTag,
  renameTag,
  type TagType,
} from "../../util/soundTags";
import {
  deleteQuestion,
  validateBandName,
  validateTagName,
  type NameCheck,
} from "../../util/usageSettings";
import { addHeading, addHelp, addIconLabel } from "./icons";
import VolumeSlider from "./VolumeSlider";

let nextPanel = 0;

/** The name fields of a row: not the number field of a volume slider. */
const NAME_FIELD = "input[type=text]:not(.bsb-pg-volume-number)";

type Kind = "tag" | "band";

type RowAction =
  "rename" | "save" | "cancel-rename" | "delete" | "confirm" | "cancel-delete";

const ACTION_ICONS: Record<RowAction, string> = {
  rename: "pencil",
  save: "check",
  "cancel-rename": "x",
  delete: "trash-2",
  confirm: "trash-2",
  "cancel-delete": "x",
};

const TYPE_LABELS: Record<TagType, string> = {
  ambience: "Ambience",
  music: "Music",
  effect: "Effect",
};

interface Item {
  id: string;
  name: string;
  type?: TagType;
  volume?: number;
}

interface Section {
  error: HTMLElement;
  list: HTMLElement;
  empty: HTMLElement;
  input: HTMLInputElement;
  type?: HTMLSelectElement;
}

/**
 * The Usage settings tab: the sort tags, the volume of the three default bands, and the bands the
 * user adds. Every change goes through the plugin, with the same pure functions the windows of the
 * sidebar use. A volume slider updates its value in place: the lists are never drawn again while
 * it moves.
 */
export default class UsagePanel extends Component {
  private status: HTMLElement | undefined;
  private sections: Record<Kind, Section> | undefined;
  private editing: Record<Kind, string | undefined> = {
    tag: undefined,
    band: undefined,
  };
  private confirming: Record<Kind, string | undefined> = {
    tag: undefined,
    band: undefined,
  };
  private busy = false;
  private signatures: Record<Kind, string> = { tag: "", band: "" };
  /** What the user typed in a name field that is open, kept if the list is drawn again. */
  private draft: Record<Kind, string | undefined> = {
    tag: undefined,
    band: undefined,
  };
  /** The sliders on screen, by band id or default band type. */
  private readonly sliders = new Map<string, VolumeSlider>();
  private shownCount: number | undefined;
  private defaultsError: HTMLElement | undefined;
  private readonly uid = `bsb-pg-usage-${nextPanel++}`;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
  ) {
    super();
  }

  onload(): void {
    this.status = this.host.createDiv({
      cls: "bsb-pg-scene-status",
      attr: { role: "status" },
    });
    const root = this.host.createDiv({ cls: "bsb-pg-usage" });
    const tags = this.buildSection(root, "tag");
    this.buildDefaultBands(root);
    const bands = this.buildSection(root, "band");
    this.sections = { tag: tags, band: bands };
    this.renderList("tag");
    this.renderList("band");
    this.syncSignatures();
  }

  /** Draws again what the plugin owns, without touching a list that has not changed. */
  refresh(): void {
    if (this.busy || !this.sections) return;
    for (const kind of ["tag", "band"] as const) {
      const signature = this.makeSignature(kind);
      if (signature === this.signatures[kind]) continue;
      this.signatures[kind] = signature;
      const ids = this.items(kind).map((item) => item.id);
      if (
        this.editing[kind] !== undefined &&
        !ids.includes(this.editing[kind])
      ) {
        this.editing[kind] = undefined;
        this.draft[kind] = undefined;
      }
      const asked = this.confirming[kind];
      if (asked !== undefined && !ids.includes(asked)) {
        this.confirming[kind] = undefined;
      }
      this.redraw(kind);
    }
    this.syncVolumes();
  }
  // ===== Structure =====

  private buildSection(root: HTMLElement, kind: Kind): Section {
    const wrap = root.createEl("section", { cls: "bsb-pg-usage-section" });
    addHeading(
      wrap,
      "h3",
      kind === "tag" ? "tag" : "audio-lines",
      kind === "tag" ? "Tags" : "Your bands",
    );
    addHelp(
      wrap,
      kind === "tag" ? "About tags" : "About bands",
      kind === "tag"
        ? "A tag helps you find sounds. It never changes how a sound plays."
        : "A band decides how its sounds behave (its type) and how loud they are. Deleting a band sends its sounds back to their default band.",
    );
    const error = wrap.createDiv({
      cls: "bsb-pg-scene-error",
      attr: { role: "alert", id: `${this.uid}-err-${kind}` },
    });
    const empty = wrap.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text:
        kind === "tag"
          ? "No tag yet. Type a name below to add one."
          : "No band of your own yet. Type a name below to add one.",
    });
    const list = wrap.createEl("ul", {
      cls: "bsb-pg-usage-list",
      attr: {
        "aria-label": kind === "tag" ? "Tags" : "Bands of your own",
      },
    });
    list.setAttribute("role", "list");
    const add = wrap.createDiv({ cls: "bsb-pg-usage-add" });
    const label = add.createEl("label", { cls: "bsb-pg-lib-field" });
    label.createSpan({ text: kind === "tag" ? "New tag" : "New band" });
    const input = label.createEl("input", {
      type: "text",
      attr: { maxlength: String(MAX_NAME_LENGTH), autocomplete: "off" },
    });
    let type: HTMLSelectElement | undefined;
    if (kind === "band") {
      const typeLabel = add.createEl("label", { cls: "bsb-pg-lib-field" });
      typeLabel.createSpan({ text: "Type of the new band" });
      type = typeLabel.createEl("select");
      for (const value of TAG_TYPES) {
        type.createEl("option", { value, text: TYPE_LABELS[value] });
      }
      type.value = "effect";
    }
    const button = add.createEl("button", {
      cls: "mod-cta",
      attr: { type: "button" },
    });
    addIconLabel(button, "plus", kind === "tag" ? "Add tag" : "Add band");

    this.registerDomEvent(button, "click", () => this.add(kind));
    this.registerDomEvent(input, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      this.add(kind);
    });
    this.registerDomEvent(input, "input", () => this.clearError(kind));
    this.registerDomEvent(list, "click", (event: MouseEvent) => {
      const target = (event.target as Element | null)?.closest<HTMLElement>(
        "button[data-action]",
      );
      const id = target?.closest<HTMLElement>("li[data-id]")?.dataset.id;
      const action = target?.dataset.action as RowAction | undefined;
      if (target && id !== undefined && action) this.act(kind, id, action);
    });
    this.registerDomEvent(list, "keydown", (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const id = target?.closest<HTMLElement>("li[data-id]")?.dataset.id;
      if (id === undefined || event.isComposing) return;
      if (target?.matches(NAME_FIELD)) {
        if (event.key === "Enter") {
          event.preventDefault();
          this.act(kind, id, "save");
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          this.act(kind, id, "cancel-rename");
        }
      } else if (
        event.key === "Escape" &&
        this.confirming[kind] === id &&
        target?.closest(".bsb-pg-usage-confirm")
      ) {
        event.preventDefault();
        event.stopPropagation();
        this.act(kind, id, "cancel-delete");
      }
    });
    this.registerDomEvent(list, "change", (event: Event) => {
      const target = event.target as HTMLSelectElement | null;
      const id = target?.closest<HTMLElement>("li[data-id]")?.dataset.id;
      if (target?.matches("select") && id !== undefined) {
        this.changeType(id, target.value);
      }
    });
    this.registerDomEvent(list, "input", (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (target?.matches(NAME_FIELD)) this.draft[kind] = target.value;
    });
    return { error, list, empty, input, type };
  }

  private buildDefaultBands(root: HTMLElement): void {
    const wrap = root.createEl("section", { cls: "bsb-pg-usage-section" });
    addHeading(wrap, "h3", "sliders-horizontal", "Default bands");
    addHelp(
      wrap,
      "About default bands",
      "Music, Ambience and Effect always exist. They cannot be renamed or deleted; you set how loud each one is.",
    );
    this.defaultsError = wrap.createDiv({
      cls: "bsb-pg-scene-error",
      attr: { role: "alert" },
    });
    const list = wrap.createEl("ul", {
      cls: "bsb-pg-usage-list",
      attr: { "aria-label": "Default bands", role: "list" },
    });
    for (const type of TAG_TYPES) {
      const row = list.createEl("li", { cls: "bsb-pg-usage-row" });
      row.createSpan({
        cls: "bsb-pg-usage-name",
        text: DEFAULT_BAND_NAMES[type],
      });
      this.buildSlider(row, type, DEFAULT_BAND_NAMES[type]);
    }
  }

  private buildSlider(row: HTMLElement, id: string, name: string): void {
    this.dropSlider(id);
    const slider = new VolumeSlider(row, {
      label: `Volume of band ${name}`,
      hideLabel: true,
      value01: this.volumeOf(id),
      attrs: { "data-band": id, "data-key": `slider:${id}` },
      onInput: (value) => this.writeVolume(id, slider, value),
    });
    this.addChild(slider);
    this.sliders.set(id, slider);
  }

  private dropSlider(id: string): void {
    const slider = this.sliders.get(id);
    if (!slider) return;
    this.removeChild(slider);
    this.sliders.delete(id);
  }
  // ===== Reading the plugin =====

  private items(kind: Kind): Item[] {
    if (kind === "tag") {
      return this.plugin
        .getSoundTags()
        .map((tag) => ({ id: tag.id, name: tag.name }));
    }
    return this.plugin.getUserBands().map((band) => ({
      id: band.id,
      name: band.name,
      type: band.type,
      volume: band.volume,
    }));
  }

  private volumeOf(id: string): number {
    if (isTagType(id)) return this.plugin.getBandVolumes()[id];
    return (
      this.plugin.getUserBands().find((band) => band.id === id)?.volume ?? 1
    );
  }

  /** What decides whether a list must be drawn again: the ids, names and types, not the volumes. */
  private makeSignature(kind: Kind): string {
    return JSON.stringify(
      this.items(kind).map((item) => [item.id, item.name, item.type]),
    );
  }

  private syncSignatures(): void {
    this.signatures = {
      tag: this.makeSignature("tag"),
      band: this.makeSignature("band"),
    };
  }
  /** Called by the plugin when a volume moves elsewhere. Puts the sliders in line with it, except the one the user holds. */
  syncVolumes(): void {
    if (this.busy) return;
    for (const [id, slider] of this.sliders) {
      if (!slider.isHeld()) slider.setValue(this.volumeOf(id));
    }
  }
  // ===== Drawing =====

  private redraw(kind: Kind): void {
    const section = this.sections?.[kind];
    if (!section) return;
    const active = section.list.ownerDocument.activeElement;
    const key =
      active !== null && section.list.contains(active)
        ? active.getAttribute("data-key")
        : null;
    this.renderList(kind);
    if (key !== null && !this.focusKey(key)) section.input.focus();
  }

  private renderList(kind: Kind): void {
    const section = this.sections?.[kind];
    if (!section) return;
    const items = this.items(kind);
    if (kind === "band") {
      for (const id of [...this.sliders.keys()]) {
        if (!isTagType(id)) this.dropSlider(id);
      }
    }
    section.list.empty();
    section.empty.hidden = items.length > 0;
    section.list.hidden = items.length === 0;
    for (const item of items) {
      const row = section.list.createEl("li", {
        cls: "bsb-pg-usage-row",
        attr: { "data-id": item.id },
      });
      if (this.confirming[kind] === item.id)
        this.renderConfirm(row, kind, item);
      else if (this.editing[kind] === item.id) this.renderEdit(row, kind, item);
      else this.renderItem(row, kind, item);
    }
  }

  private button(
    row: HTMLElement,
    kind: Kind,
    item: Item,
    action: RowAction,
    text: string,
    label: string,
    cls?: string,
    describedBy?: string,
  ): void {
    const control = row.createEl("button", {
      cls,
      attr: {
        type: "button",
        "data-action": action,
        "data-key": `${kind}:${item.id}:${action}`,
        "aria-label": label,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
      },
    });
    addIconLabel(control, ACTION_ICONS[action], text);
  }

  private renderItem(row: HTMLElement, kind: Kind, item: Item): void {
    row.createSpan({ cls: "bsb-pg-usage-name", text: item.name });
    if (kind === "band" && item.type !== undefined) {
      const select = row.createEl("select", {
        attr: {
          "aria-label": `Type of band ${item.name}`,
          "data-key": `band:${item.id}:type`,
        },
      });
      for (const type of TAG_TYPES) {
        select.createEl("option", { value: type, text: TYPE_LABELS[type] });
      }
      select.value = item.type;
      this.buildSlider(row, item.id, item.name);
    }
    this.button(row, kind, item, "rename", "Rename", `Rename ${item.name}`);
    this.button(row, kind, item, "delete", "Delete", `Delete ${item.name}`);
  }

  private renderEdit(row: HTMLElement, kind: Kind, item: Item): void {
    row.createEl("input", {
      type: "text",
      attr: {
        maxlength: String(MAX_NAME_LENGTH),
        autocomplete: "off",
        value: this.draft[kind] ?? item.name,
        "aria-label": `New name of ${kind} ${item.name}`,
        "data-key": `${kind}:${item.id}:input`,
      },
    });
    this.button(
      row,
      kind,
      item,
      "save",
      "Save",
      `Save the new name of ${item.name}`,
      "mod-cta",
    );
    this.button(
      row,
      kind,
      item,
      "cancel-rename",
      "Cancel",
      `Cancel renaming ${item.name}`,
    );
  }

  private renderConfirm(row: HTMLElement, kind: Kind, item: Item): void {
    row.addClass("is-confirming");
    const count =
      kind === "tag"
        ? this.plugin.getTagUsage(item.id)
        : this.plugin.getBandUsage(item.id);
    this.shownCount = count;
    const group = row.createDiv({
      cls: "bsb-pg-usage-confirm",
      attr: { role: "group", "aria-label": `Delete ${item.name}` },
    });
    const questionId = `${this.uid}-q-${kind}`;
    group.createEl("p", {
      text: deleteQuestion(kind, item.name, count),
      attr: { id: questionId },
    });
    this.button(
      group,
      kind,
      item,
      "confirm",
      "Confirm delete",
      `Confirm delete ${item.name}`,
      "mod-warning",
      questionId,
    );
    this.button(
      group,
      kind,
      item,
      "cancel-delete",
      "Cancel",
      `Cancel deleting ${item.name}`,
    );
  }
  private focusKey(key: string): boolean {
    const target = this.host.querySelector<HTMLElement>(
      `[data-key="${CSS.escape(key)}"]`,
    );
    if (!target) return false;
    target.focus();
    if (target.matches('input[type="text"]')) {
      (target as HTMLInputElement).select();
    }
    return true;
  }

  // ===== Actions =====

  /** Runs a change of the plugin without drawing the lists twice. */
  private change(apply: () => void): void {
    this.busy = true;
    try {
      apply();
    } finally {
      this.busy = false;
    }
    this.syncSignatures();
  }

  private validate(kind: Kind, raw: string, exceptId?: string): NameCheck {
    return kind === "tag"
      ? validateTagName(this.plugin.getSoundTags(), raw, exceptId)
      : validateBandName(this.plugin.getUserBands(), raw, exceptId);
  }

  private showError(kind: Kind, message: string, field?: HTMLElement): void {
    const section = this.sections?.[kind];
    if (!section) return;
    section.error.textContent = message;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", section.error.id);
    }
  }

  private clearError(kind: Kind): void {
    const section = this.sections?.[kind];
    if (!section) return;
    section.error.textContent = "";
    this.host
      .querySelectorAll(`[aria-describedby="${section.error.id}"]`)
      .forEach((field) => {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
      });
  }
  private announce(message: string): void {
    if (this.status) this.status.textContent = message;
  }

  /** True, with the reason shown, when a change would not be kept. */
  private blocked(kind: Kind): boolean {
    const reason = this.plugin.getWriteBlocker();
    if (reason === null) return false;
    this.showError(kind, reason);
    return true;
  }

  private add(kind: Kind): void {
    const section = this.sections?.[kind];
    if (!section) return;
    const check = this.validate(kind, section.input.value);
    if (!check.ok) {
      this.showError(kind, check.message, section.input);
      section.input.focus();
      return;
    }
    if (this.blocked(kind)) {
      section.input.focus();
      return;
    }
    this.change(() => {
      if (kind === "tag") {
        this.plugin.setSoundTags(
          addTag(this.plugin.getSoundTags(), check.name),
        );
      } else {
        const chosen = section.type?.value;
        const type = isTagType(chosen) ? chosen : "effect";
        this.plugin.setUserBands(
          addBand(this.plugin.getUserBands(), check.name, type),
        );
      }
    });
    section.input.value = "";
    this.clearError(kind);
    this.renderList(kind);
    this.announce(`${kind === "tag" ? "Tag" : "Band"} “${check.name}” added.`);
    section.input.focus();
  }

  private act(kind: Kind, id: string, action: RowAction): void {
    const item = this.items(kind).find((candidate) => candidate.id === id);
    if (!item) return;
    this.clearError(kind);
    switch (action) {
      case "rename":
        this.draft[kind] = undefined;
        this.editing[kind] = id;
        this.confirming[kind] = undefined;
        this.renderList(kind);
        this.focusKey(`${kind}:${id}:input`);
        break;
      case "cancel-rename":
        this.draft[kind] = undefined;
        this.editing[kind] = undefined;
        this.renderList(kind);
        this.focusKey(`${kind}:${id}:rename`);
        break;
      case "save":
        this.commitRename(kind, item);
        break;
      case "delete":
        this.confirming[kind] = id;
        this.editing[kind] = undefined;
        this.renderList(kind);
        this.focusKey(`${kind}:${id}:confirm`);
        break;
      case "cancel-delete":
        this.confirming[kind] = undefined;
        this.renderList(kind);
        this.focusKey(`${kind}:${id}:delete`);
        break;
      case "confirm":
        this.confirmDelete(kind, item);
        break;
    }
  }

  private commitRename(kind: Kind, item: Item): void {
    const input = this.host.querySelector<HTMLInputElement>(
      `[data-key="${CSS.escape(`${kind}:${item.id}:input`)}"]`,
    );
    if (!input) return;
    const check = this.validate(kind, input.value, item.id);
    if (!check.ok) {
      this.showError(kind, check.message, input);
      input.focus();
      return;
    }
    if (check.name !== item.name) {
      if (this.blocked(kind)) {
        input.focus();
        return;
      }
      this.change(() => {
        if (kind === "tag") {
          this.plugin.setSoundTags(
            renameTag(this.plugin.getSoundTags(), item.id, check.name),
          );
        } else {
          this.plugin.setUserBands(
            renameBand(this.plugin.getUserBands(), item.id, check.name),
          );
        }
      });
      this.announce(`Renamed “${item.name}” to “${check.name}”.`);
    }
    this.draft[kind] = undefined;
    this.editing[kind] = undefined;
    this.renderList(kind);
    this.focusKey(`${kind}:${item.id}:rename`);
  }

  private confirmDelete(kind: Kind, item: Item): void {
    if (this.blocked(kind)) return;
    const count =
      kind === "tag"
        ? this.plugin.getTagUsage(item.id)
        : this.plugin.getBandUsage(item.id);
    if (this.shownCount !== undefined && count !== this.shownCount) {
      this.renderList(kind);
      this.announce(
        `The number of sounds changed. ${deleteQuestion(kind, item.name, count)}`,
      );
      this.focusKey(`${kind}:${item.id}:confirm`);
      return;
    }
    const position = this.items(kind).findIndex(
      (candidate) => candidate.id === item.id,
    );
    this.change(() => {
      if (kind === "tag") {
        this.plugin.setSoundTags(
          removeTag(this.plugin.getSoundTags(), item.id),
        );
      } else {
        this.plugin.setUserBands(
          removeBand(this.plugin.getUserBands(), item.id),
        );
      }
    });
    this.confirming[kind] = undefined;
    this.renderList(kind);
    this.announce(`${kind === "tag" ? "Tag" : "Band"} “${item.name}” deleted.`);
    const left = this.items(kind);
    const next = left[Math.min(position, left.length - 1)];
    if (!next || !this.focusKey(`${kind}:${next.id}:delete`)) {
      this.sections?.[kind].input.focus();
    }
  }
  private changeType(id: string, value: string): void {
    const band = this.plugin.getUserBands().find((b) => b.id === id);
    if (!band || !isTagType(value)) return;
    if (this.blocked("band")) {
      this.renderList("band");
      this.focusKey(`band:${id}:type`);
      return;
    }
    this.clearError("band");
    this.change(() =>
      this.plugin.setUserBands(
        setBandType(this.plugin.getUserBands(), id, value),
      ),
    );
    this.announce(`The type of “${band.name}” is now ${TYPE_LABELS[value]}.`);
  }

  private writeVolume(id: string, slider: VolumeSlider, volume: number): void {
    const isDefault = isTagType(id);
    const reason = this.plugin.getWriteBlocker();
    if (reason !== null) {
      if (isDefault && this.defaultsError) {
        this.defaultsError.textContent = reason;
      } else {
        this.showError("band", reason);
      }
      slider.setValue(this.volumeOf(id));
      return;
    }
    if (this.defaultsError) this.defaultsError.textContent = "";
    this.clearError("band");
    this.change(() => this.plugin.setBandVolumeFromSlider(id, volume));
  }
}
