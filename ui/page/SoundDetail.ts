import { Component, Menu, setIcon } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import type { TreeFile } from "../../util/libraryTree";
import { sceneOf } from "../../util/collections";
import { isListening, type PlaybackState } from "../../util/isolatedPlayback";
import { addPath } from "../../util/sceneEdit";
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
  scene: HTMLButtonElement;
  sceneHint: HTMLElement;
  sceneStatus: HTMLElement;
  listen: HTMLButtonElement;
  listenIcon: HTMLElement;
  listenLabel: HTMLElement;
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

    const listenBox = host.createDiv({ cls: "bsb-pg-lib-listen" });
    const listenRow = listenBox.createDiv({ cls: "bsb-pg-lib-listenrow" });
    const listen = listenRow.createEl("button", {
      cls: "bsb-pg-lib-listenbtn",
      attr: { type: "button" },
    });
    const listenIcon = listen.createSpan({ cls: "bsb-pg-lib-listenicon" });
    const listenLabel = listen.createSpan({ text: "Listen" });
    const listenStatus = listenRow.createDiv({
      cls: "bsb-pg-lib-listenstatus",
      attr: { role: "status" },
    });
    const listenError = listenRow.createDiv({
      cls: "bsb-pg-lib-listenerror",
      attr: { role: "alert" },
    });
    const volumeLabel = listenRow.createEl("label", {
      cls: "bsb-pg-lib-volume",
    });
    volumeLabel.createSpan({ text: "Listening volume" });
    const volume = volumeLabel.createEl("input", {
      type: "range",
      attr: { min: "0", max: "1", step: "0.05" },
    });
    listenBox.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text: "Local preview: it does not affect the scene. Enter plays, Escape stops.",
      attr: { id: `${this.id}-preview` },
    });
    listen.setAttr("aria-describedby", `${this.id}-preview`);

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

    const scene = host.createEl("button", {
      cls: "bsb-pg-lib-scenebtn",
      text: "Add to scene…",
      attr: { type: "button", "aria-haspopup": "menu" },
    });
    const sceneHint = host.createEl("p", { cls: "bsb-pg-lib-hint" });
    const sceneStatus = host.createDiv({
      cls: "bsb-pg-lib-scenestatus",
      attr: { role: "status" },
    });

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
      scene,
      sceneHint,
      sceneStatus,
      listen,
      listenIcon,
      listenLabel,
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
    this.registerDomEvent(scene, "click", () => this.openSceneMenu());
    this.registerDomEvent(listen, "click", () => {
      if (!this.file) return;
      if (isListening(this.player.getState(), this.file.path))
        this.player.stop();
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

  /** Shows a sound, or nothing. A sound that plays keeps playing. */
  show(file: TreeFile | undefined): void {
    if (file?.path !== this.file?.path) {
      this.wasActive = false;
      this.els?.sceneStatus.setText("");
    }
    this.file = file;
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
    const inScenes = this.plugin.sceneSoundExists(file.path);
    els.scene.hidden = !inScenes;
    els.scene.setAttr("aria-label", `Add to scene… (${file.name})`);
    els.sceneHint.hidden = inScenes;
    const sceneHint = this.plugin.isSceneLibraryReady()
      ? "This sound cannot join a scene: a scene only holds sounds from a folder of the library."
      : "Library not loaded: scenes cannot be edited yet.";
    if (els.sceneHint.textContent !== sceneHint)
      els.sceneHint.setText(sceneHint);
    this.renderTags(file.path);
    this.renderBands(file.path);
    this.renderListening(this.player.getState());
  }

  private openSceneMenu(): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    const scenes = this.plugin.getCollections().scenes;
    const menu = new Menu();
    for (const scene of scenes) {
      const has = scene.paths.includes(file.path);
      menu.addItem((item) =>
        item
          .setTitle(scene.name)
          .setChecked(has)
          .setDisabled(has)
          .onClick(() => this.addToScene(scene.id, file)),
      );
    }
    if (scenes.length > 0) menu.addSeparator();
    menu.addItem((item) =>
      item.setTitle("New scene").onClick(() => this.addToNewScene(file)),
    );
    const rect = els.scene.getBoundingClientRect();
    menu.showAtPosition(
      { x: rect.left, y: rect.bottom },
      els.scene.ownerDocument,
    );
  }

  private addToScene(id: string, file: TreeFile): void {
    const blocker = this.plugin.getSceneWriteBlocker();
    const scene = sceneOf(this.plugin.getCollections().scenes, id);
    if (blocker !== null) {
      this.say(blocker);
    } else if (!scene) {
      this.say("That scene no longer exists.");
    } else if (
      this.plugin.updateScenePaths(id, addPath(scene.paths, file.path))
    ) {
      this.say(`${file.name} added to ${scene.name}.`);
    } else {
      this.say("The sound could not be added to the scene.");
    }
  }

  private addToNewScene(file: TreeFile): void {
    const created = this.plugin.createSceneWith("", file.path);
    this.say(
      created
        ? `${file.name} added to the new scene ${created.name}. Rename it in the Scene tab.`
        : (this.plugin.getSceneWriteBlocker() ??
            "The scene could not be created."),
    );
  }

  private say(text: string): void {
    this.els?.sceneStatus.setText(text);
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
    const active = isListening(state, file.path);
    const icon = active ? "square" : "play";
    if (els.listenIcon.dataset.icon !== icon) {
      els.listenIcon.dataset.icon = icon;
      setIcon(els.listenIcon, icon);
    }
    els.listenLabel.setText(active ? "Stop" : "Listen");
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
