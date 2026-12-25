import { Component } from "obsidian";
import { tr } from "../../i18n";
import {
  VOLUME_MARKS,
  VOLUME_MAX,
  VOLUME_MIN,
  VOLUME_STEP,
  clampPercent,
  percentToVolume,
  resolveFieldInput,
  volumeLabel,
  volumeToPercent,
} from "../../util/volumeScale";

let nextSlider = 0;

export interface VolumeSliderOptions {
  /** The name of the slider: a visible label, linked to the range. */
  label: string;
  /** The volume to show, between 0 and 1. */
  value01: number;
  /** The label stays for assistive technology only, when the row already names what it sets. */
  hideLabel?: boolean;
  /** Attributes added to the range input, for the code that looks it up. */
  attrs?: Record<string, string>;
  /**
   * Called at every move, and when a typed value is accepted: the place to hear
   * or apply it. The consumer may refuse the value; it then calls `setValue`
   * with the one to show.
   */
  onInput?: (value01: number) => void;
  /**
   * Called when the gesture ends, and when a typed value is accepted: the place
   * to save it. It carries the value that was proposed, even if `onInput` has
   * refused it in the meantime.
   */
  onChange?: (value01: number) => void;
}

/**
 * The volume slider of the full page: a native range from 0 to 100, its value
 * in words ("Muted" or "45 %"), and a number field to type a value without
 * dragging. The stored volume stays between 0 and 1.
 */
export default class VolumeSlider extends Component {
  readonly root: HTMLElement;
  private readonly range: HTMLInputElement;
  private readonly field: HTMLInputElement;
  private readonly readout: HTMLElement;
  private readonly status: HTMLElement;
  private percent: number;
  private pointerHeld = false;
  private fieldDirty = false;

  constructor(
    host: HTMLElement,
    private readonly options: VolumeSliderOptions,
  ) {
    super();
    const id = `bsb-pg-volume-${nextSlider++}`;
    this.percent = volumeToPercent(options.value01);
    this.root = host.createDiv({ cls: "bsb-pg-volume" });
    this.root.createEl("label", {
      cls: options.hideLabel
        ? ["bsb-pg-volume-label", "bsb-pg-volume-sronly"]
        : "bsb-pg-volume-label",
      text: options.label,
      attr: { for: id },
    });
    const control = this.root.createDiv({ cls: "bsb-pg-volume-control" });
    const track = control.createDiv({ cls: "bsb-pg-volume-track" });
    this.range = track.createEl("input", {
      type: "range",
      cls: "bsb-pg-volume-range",
      attr: {
        id,
        min: String(VOLUME_MIN),
        max: String(VOLUME_MAX),
        step: String(VOLUME_STEP),
        ...options.attrs,
      },
    });
    const marks = track.createDiv({
      cls: "bsb-pg-volume-marks",
      attr: { "aria-hidden": "true" },
    });
    for (const mark of VOLUME_MARKS) {
      marks.createSpan({
        cls: "bsb-pg-volume-mark",
        text: String(mark),
        attr: { "data-mark": String(mark) },
      });
    }
    this.readout = control.createSpan({
      cls: "bsb-pg-volume-value",
      attr: { "aria-hidden": "true" },
    });
    const fieldBox = control.createDiv({ cls: "bsb-pg-volume-fieldbox" });
    this.field = fieldBox.createEl("input", {
      type: "text",
      cls: "bsb-pg-volume-number",
      attr: {
        inputmode: "numeric",
        autocomplete: "off",
        maxlength: "8",
        "aria-label": tr("volume.inPercent", { label: options.label }),
        ...(options.attrs?.["data-key"] !== undefined
          ? { "data-key": `${options.attrs["data-key"]}:number` }
          : {}),
      },
    });
    fieldBox.createSpan({
      cls: "bsb-pg-volume-unit",
      text: "%",
      attr: { "aria-hidden": "true" },
    });
    // Said after a value is typed; a moving thumb already speaks through aria-valuetext.
    this.status = this.root.createDiv({
      cls: "bsb-pg-volume-sronly",
      attr: { role: "status" },
    });
    this.render();
  }

  onload(): void {
    const doc = this.root.ownerDocument;
    this.registerDomEvent(this.range, "pointerdown", () => {
      this.pointerHeld = true;
    });
    this.registerDomEvent(doc, "pointerup", () => {
      this.pointerHeld = false;
    });
    this.registerDomEvent(doc, "pointercancel", () => {
      this.pointerHeld = false;
    });
    this.registerDomEvent(this.range, "input", () => {
      this.percent = clampPercent(Number(this.range.value));
      this.render();
      this.options.onInput?.(percentToVolume(this.percent));
    });
    this.registerDomEvent(this.range, "change", () => {
      this.options.onChange?.(percentToVolume(this.percent));
    });
    this.registerDomEvent(this.field, "input", () => {
      this.fieldDirty = true;
    });
    this.registerDomEvent(this.field, "keydown", (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        this.commitField();
      } else if (event.key === "Escape" && this.fieldDirty) {
        event.preventDefault();
        event.stopPropagation();
        this.fieldDirty = false;
        this.render();
      }
    });
    this.registerDomEvent(this.field, "change", () => this.commitField());
  }

  /** Shows a volume between 0 and 1 without calling back. */
  setValue(value01: number): void {
    this.percent = volumeToPercent(value01);
    this.fieldDirty = false;
    this.render();
  }

  /** True while the user drags the thumb or types in the number field: do not draw this slider again. */
  isHeld(): boolean {
    const dragging =
      this.pointerHeld && this.range.ownerDocument.activeElement === this.range;
    return dragging || this.fieldDirty;
  }

  /** A typed value that cannot be read, or says the same, gives back the current one. */
  private commitField(): void {
    const decision = resolveFieldInput(this.percent, this.field.value);
    this.fieldDirty = false;
    if (decision.action === "set") {
      this.percent = decision.percent;
    }
    this.render();
    const text = tr("volume.status", {
      label: this.options.label,
      value: volumeLabel(this.percent),
    });
    if (this.status.getText() !== text) this.status.setText(text);
    if (decision.action === "set") {
      const volume = percentToVolume(this.percent);
      this.options.onInput?.(volume);
      this.options.onChange?.(volume);
    }
  }
  private render(): void {
    const percent = this.percent;
    const text = volumeLabel(percent);
    if (this.range.value !== String(percent)) {
      this.range.value = String(percent);
    }
    this.range.setAttribute("aria-valuetext", text);
    this.range.setCssProps({ "--bsb-pg-volume-ratio": String(percent / 100) });
    this.readout.setText(text);
    if (!this.fieldDirty && this.field.value !== String(percent)) {
      this.field.value = String(percent);
    }
  }
}
