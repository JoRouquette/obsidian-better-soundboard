import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { TreeFile } from "../../util/libraryTree";
import { isActive, type PlaybackState } from "../../util/isolatedPlayback";
import {
  bandOptions,
  classificationHelp,
  normalizeClassification,
  parseDefaultBand,
} from "../../util/soundClassification";
import { toggleTagId } from "../../util/soundTags";
import type IsolatedPlayer from "./IsolatedPlayer";

let nextDetail = 0;

interface DetailElements {
  name: HTMLElement;
  path: HTMLElement;
  favorite: HTMLButtonElement;
  rename: HTMLButtonElement;
  renameHint: HTMLElement;
  listen: HTMLButtonElement;
  volume: HTMLInputElement;
  listenStatus: HTMLElement;
  listenError: HTMLElement;
  tags: HTMLElement;
  band: HTMLSelectElement;
  overwrite: HTMLSelectElement;
  help: HTMLElement;
}

/**
 * The details of the selected sound: favourite, listening, sort tags and
 * bands. It writes through the plugin, which keeps the other preferences of
 * the sound (volume, loop) as they are.
 */
export default class SoundDetail extends Component {
  private file: TreeFile | undefined;
  private tagSignature = "";
  private bandSignature = "";
  private els: DetailElements | undefined;
  private stopListening: (() => void) | undefined;
  private wasActive = false;
  private readonly id = `bsb-pg-detail-${nextDetail++}`;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
    private readonly player: IsolatedPlayer,
    private readonly onRename: (file: TreeFile) => void,
  ) {
    super();
  }

  onload(): void {
    const host = this.host;
    const name = host.createEl("h3", { cls: "bsb-pg-lib-name" });
    const path = host.createEl("p", { cls: "bsb-pg-lib-path" });
    const favorite = host.createEl("button", {
      cls: "bsb-pg-lib-favorite",
      text: "Favorite",
      attr: { type: "button", "aria-pressed": "false" },
    });

    const rename = host.createEl("button", {
      cls: "bsb-pg-lib-renamebtn",
      text: "Rename",
      attr: { type: "button" },
    });
    const renameHint = host.createEl("p", { cls: "bsb-pg-lib-hint" });

    const listenBox = host.createDiv({ cls: "bsb-pg-lib-listen" });
    const listen = listenBox.createEl("button", {
      cls: "bsb-pg-lib-listenbtn",
      text: "Listen",
      attr: { type: "button" },
    });
    const volumeLabel = listenBox.createEl("label", {
      cls: "bsb-pg-lib-volume",
    });
    volumeLabel.createSpan({ text: "Listening volume" });
    const volume = volumeLabel.createEl("input", {
      type: "range",
      attr: { min: "0", max: "1", step: "0.05" },
    });
    const listenStatus = listenBox.createDiv({
      cls: "bsb-pg-lib-listenstatus",
      attr: { role: "status" },
    });
    const listenError = listenBox.createDiv({
      cls: "bsb-pg-lib-listenerror",
      attr: { role: "alert" },
    });
    listenBox.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text: "Preview only: the Stop all button of the sidebar does not stop it.",
      attr: { id: `${this.id}-preview` },
    });
    listen.setAttr("aria-describedby", `${this.id}-preview`);

    const tags = host.createEl("fieldset", { cls: "bsb-pg-lib-sorttags" });
    tags.createEl("legend", { text: "Tags" });

    const classify = host.createDiv({ cls: "bsb-pg-lib-classify" });
    const band = this.createSelect(classify, "Default band");
    const overwrite = this.createSelect(classify, "Overwrite band");
    const help = classify.createEl("p", {
      cls: "bsb-pg-lib-hint",
      attr: { id: `${this.id}-help` },
    });
    overwrite.setAttr("aria-describedby", `${this.id}-help`);

    this.els = {
      name,
      path,
      favorite,
      rename,
      renameHint,
      listen,
      volume,
      listenStatus,
      listenError,
      tags,
      band,
      overwrite,
      help,
    };
    volume.value = String(this.player.getVolume());
    this.showVolume();

    this.registerDomEvent(favorite, "click", () => {
      if (this.file) this.plugin.toggleFavoritePath(this.file.path);
    });
    this.registerDomEvent(rename, "click", () => {
      if (this.file) this.onRename(this.file);
    });
    this.registerDomEvent(listen, "click", () => {
      if (!this.file) return;
      if (isActive(this.player.getState())) this.player.stop();
      else this.player.start(this.file.path);
    });
    this.registerDomEvent(volume, "input", () => {
      this.player.setVolume(Number(volume.value));
      this.showVolume();
    });
    this.registerDomEvent(tags, "change", (event: Event) => {
      const input = event.target as HTMLInputElement | null;
      const id = input?.dataset.tagId;
      if (!this.file || !id) return;
      this.plugin.setTagIdsForPath(
        this.file.path,
        toggleTagId(this.plugin.getTagIdsForPath(this.file.path), id),
      );
    });
    this.registerDomEvent(band, "change", () => this.writeBands());
    this.registerDomEvent(overwrite, "change", () => this.writeBands());
    this.stopListening = this.player.onChange((state) =>
      this.renderListening(state),
    );
  }

  onunload(): void {
    this.stopListening?.();
  }

  /** Shows a sound, or nothing: the player follows the selection. */
  show(file: TreeFile | undefined): void {
    if (file?.path !== this.file?.path) this.wasActive = false;
    this.file = file;
    this.player.select(file?.path);
    this.render();
  }

  /** Draws again what the plugin owns: favourite, tags, bands. */
  render(): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    els.name.setText(file.name);
    els.path.setText(file.path);
    const favorite = this.plugin.getCollections().favorites.includes(file.path);
    els.favorite.setAttr("aria-pressed", String(favorite));
    els.favorite.toggleClass("is-active", favorite);
    els.listen.setAttr("aria-label", `Listen to ${file.name}`);
    els.rename.setAttr("aria-label", `Rename ${file.name}`);
    const blocker = this.plugin.getRenameBlocker(file.path);
    els.rename.hidden = blocker !== null;
    els.renameHint.hidden = blocker === null;
    if (els.renameHint.textContent !== (blocker ?? ""))
      els.renameHint.setText(blocker ?? "");
    this.renderTags(file.path);
    this.renderBands(file.path);
    this.renderListening(this.player.getState());
  }

  private createSelect(host: HTMLElement, label: string): HTMLSelectElement {
    const wrap = host.createEl("label", { cls: "bsb-pg-lib-field" });
    wrap.createSpan({ text: label });
    return wrap.createEl("select");
  }

  private showVolume(): void {
    const volume = this.els?.volume;
    if (volume)
      volume.setAttr(
        "aria-valuetext",
        `${Math.round(Number(volume.value) * 100)}%`,
      );
  }

  private renderTags(path: string): void {
    const els = this.els;
    if (!els) return;
    const tags = this.plugin.getSoundTags();
    const signature = tags.map((tag) => `${tag.id}:${tag.name}`).join("|");
    const checked = this.plugin.getTagIdsForPath(path);
    if (signature !== this.tagSignature) {
      this.tagSignature = signature;
      for (const child of Array.from(els.tags.children)) {
        if (child.tagName !== "LEGEND") child.remove();
      }
      if (tags.length === 0) {
        els.tags.createEl("p", {
          cls: "bsb-pg-lib-hint",
          text: "No tags yet. Create some in the Usage settings tab.",
        });
      }
      for (const tag of tags) {
        const label = els.tags.createEl("label", { cls: "bsb-pg-lib-tag" });
        label.createEl("input", {
          type: "checkbox",
          attr: { "data-tag-id": tag.id },
        });
        label.createSpan({ text: tag.name });
      }
    }
    for (const box of Array.from(
      els.tags.querySelectorAll<HTMLInputElement>("input[data-tag-id]"),
    )) {
      box.checked = checked.includes(box.dataset.tagId ?? "");
    }
  }

  private renderBands(path: string): void {
    const els = this.els;
    if (!els) return;
    const userBands = this.plugin.getUserBands();
    const options = bandOptions(userBands);
    const signature = JSON.stringify([options.defaults, options.overwrites]);
    if (signature !== this.bandSignature) {
      this.bandSignature = signature;
      els.band.empty();
      for (const option of options.defaults) {
        els.band.createEl("option", {
          value: option.value,
          text: option.label,
        });
      }
      els.overwrite.empty();
      for (const option of options.overwrites) {
        els.overwrite.createEl("option", {
          value: option.value,
          text: option.label,
        });
      }
    }
    const { band, overwrite } = this.plugin.getBandsForPath(path);
    els.band.value = band ?? "effect";
    els.overwrite.value = overwrite ?? "";
    if (els.overwrite.value !== (overwrite ?? "")) els.overwrite.value = "";
    els.help.setText(classificationHelp(overwrite, userBands));
  }

  private writeBands(): void {
    const els = this.els;
    if (!els || !this.file) return;
    const next = normalizeClassification(
      {
        band: parseDefaultBand(els.band.value),
        overwrite: els.overwrite.value === "" ? undefined : els.overwrite.value,
      },
      this.plugin.getUserBands(),
    );
    this.plugin.setBandsForPath(this.file.path, next.band, next.overwrite);
  }

  private renderListening(state: PlaybackState): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    const mine = state.status !== "idle" && state.path === file.path;
    const active = mine && isActive(state);
    els.listen.setText(active ? "Stop" : "Listen");
    els.listen.setAttr(
      "aria-label",
      `${active ? "Stop" : "Listen to"} ${file.name}`,
    );
    // Stop, or the end of the sound, is said: a button that changes its name is not announced.
    let status = "";
    if (active) {
      this.wasActive = true;
      status = state.status === "loading" ? "Loading…" : "Playing";
    } else if (mine) {
      this.wasActive = false;
    } else if (this.wasActive) {
      status = "Stopped";
    }
    const error = mine && state.status === "error" ? state.message : "";
    // A screen reader announces a live region each time its text is set.
    if (els.listenStatus.getText() !== status) els.listenStatus.setText(status);
    if (els.listenError.getText() !== error) els.listenError.setText(error);
  }
}
