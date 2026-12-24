import { Component } from "obsidian";
import type BetterSoundboardPlugin from "../../main";
import {
  MAX_SCENE_NAME,
  cleanSceneName,
  type Scene,
} from "../../util/collections";
import { isActive, type PlaybackState } from "../../util/isolatedPlayback";
import {
  addPath,
  canRemovePath,
  moveAnnouncement,
  movePath,
  removePath,
  reorderPath,
  replacePath,
  sceneRows,
  scenePanelState,
  soundFolder,
  soundName,
  type SceneRow,
} from "../../util/sceneEdit";
import { addIcon, addIconLabel, swapIcon } from "./icons";
import IsolatedPlayer from "./IsolatedPlayer";
import SceneSoundPicker from "./SceneSoundPicker";

let nextPanel = 0;

type RowAction = "listen" | "up" | "down" | "replace" | "remove";

const ROW_ICONS: Record<RowAction, string> = {
  listen: "play",
  up: "arrow-up",
  down: "arrow-down",
  replace: "replace",
  remove: "trash-2",
};

/** Where the focus goes after the list is drawn again. */
type FocusTarget =
  | { kind: "row"; path: string; action: RowAction }
  | { kind: "select" | "add" | "delete" | "panel" };

interface PanelElements {
  empty: HTMLElement;
  body: HTMLElement;
  select: HTMLSelectElement;
  name: HTMLInputElement;
  del: HTMLButtonElement;
  confirm: HTMLElement;
  confirmText: HTMLElement;
  confirmYes: HTMLButtonElement;
  confirmNo: HTMLButtonElement;
  notice: HTMLElement;
  error: HTMLElement;
  status: HTMLElement;
  list: HTMLElement;
  add: HTMLButtonElement;
}

/**
 * The Scene tab: pick a scene, rename it, put its sounds in order, add,
 * replace and remove sounds, delete it. It never launches a scene: the sidebar
 * does that. Every change goes through the plugin, which keeps the id of the
 * scene, so its command and its place in the sidebar stay.
 */
export default class ScenePanel extends Component {
  private els: PanelElements | undefined;
  private readonly player: IsolatedPlayer;
  private readonly id = `bsb-pg-scene-${nextPanel++}`;
  private selectedId: string | undefined;
  private shownId: string | undefined;
  private selectSignature = "";
  private confirming = false;
  private pendingFocus: FocusTarget | undefined;
  private listenButtons = new Map<string, HTMLButtonElement>();
  private listenError = false;
  private lastListenStatus = "idle";
  private deleting = false;
  private dragFrom: string | undefined;
  private stopListening: (() => void) | undefined;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
    selectedId: string | undefined,
    private readonly onSelect: (id: string | undefined) => void,
  ) {
    super();
    this.selectedId = selectedId;
    this.player = new IsolatedPlayer(host, plugin);
  }

  onload(): void {
    this.addChild(this.player);
    const host = this.host;
    const status = host.createDiv({
      cls: "bsb-pg-scene-status",
      attr: { role: "status" },
    });
    const empty = host.createEl("p", {
      cls: "bsb-pg-lib-hint",
      attr: { tabindex: "-1" },
    });
    const body = host.createDiv({ cls: "bsb-pg-scene" });

    const top = body.createDiv({ cls: "bsb-pg-scene-top" });
    const selectLabel = top.createEl("label", { cls: "bsb-pg-lib-field" });
    selectLabel.createSpan({ text: "Scene" });
    const select = selectLabel.createEl("select");
    const nameLabel = top.createEl("label", { cls: "bsb-pg-lib-field" });
    nameLabel.createSpan({ text: "Scene name" });
    const name = nameLabel.createEl("input", {
      type: "text",
      attr: { maxlength: String(MAX_SCENE_NAME), autocomplete: "off" },
    });
    const del = top.createEl("button", { attr: { type: "button" } });
    addIconLabel(del, "trash-2", "Delete scene");

    const confirm = body.createDiv({
      cls: "bsb-pg-scene-confirm",
      attr: { role: "group", "aria-label": "Confirm the deletion" },
    });
    const confirmText = confirm.createEl("p", {
      attr: { id: `${this.id}-confirm` },
    });
    const confirmButtons = confirm.createDiv({ cls: "bsb-pg-scene-buttons" });
    const confirmYes = confirmButtons.createEl("button", {
      cls: "mod-warning",
      attr: { type: "button", "aria-describedby": `${this.id}-confirm` },
    });
    addIconLabel(confirmYes, "trash-2", "Confirm delete");
    const confirmNo = confirmButtons.createEl("button", {
      attr: { type: "button" },
    });
    addIconLabel(confirmNo, "x", "Cancel");
    confirm.hidden = true;

    const notice = body.createEl("p", { cls: "bsb-pg-lib-hint" });
    const error = body.createDiv({
      cls: "bsb-pg-scene-error",
      attr: { role: "alert" },
    });
    const list = body.createEl("ol", {
      cls: "bsb-pg-scene-list",
      attr: { "aria-label": "Sounds of the scene, in the order they start" },
    });
    const add = body.createEl("button", {
      cls: "bsb-pg-scene-add",
      attr: { type: "button" },
    });
    addIconLabel(add, "plus", "Add a sound");
    body.createEl("p", {
      cls: "bsb-pg-lib-hint",
      text: "Listening here is a preview. You launch a scene from the sidebar.",
    });

    this.els = {
      empty,
      body,
      select,
      name,
      del,
      confirm,
      confirmText,
      confirmYes,
      confirmNo,
      notice,
      error,
      status,
      list,
      add,
    };

    this.registerDomEvent(select, "change", () => this.choose(select.value));
    this.registerDomEvent(name, "change", () => this.commitName());
    this.registerDomEvent(name, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      const scene = this.currentScene();
      if (scene) name.value = scene.name;
      this.clearError();
    });
    this.registerDomEvent(del, "click", () => this.askDelete());
    this.registerDomEvent(confirmYes, "click", () => this.confirmDelete());
    this.registerDomEvent(confirmNo, "click", () => this.cancelDelete(true));
    this.registerDomEvent(confirm, "keydown", (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      this.cancelDelete(true);
    });
    this.registerDomEvent(add, "click", () => this.openPicker("add"));
    this.registerDomEvent(list, "click", (event: MouseEvent) => {
      const button = (
        event.target as Element | null
      )?.closest<HTMLButtonElement>("button[data-action]");
      const path = button?.closest<HTMLElement>("li[data-path]")?.dataset.path;
      const action = button?.dataset.action as RowAction | undefined;
      if (button && path !== undefined && action) this.act(action, path);
    });
    this.registerDomEvent(list, "dragstart", (event: DragEvent) =>
      this.onDragStart(event),
    );
    this.registerDomEvent(list, "dragover", (event: DragEvent) =>
      this.onDragOver(event),
    );
    this.registerDomEvent(list, "drop", (event: DragEvent) =>
      this.onDrop(event),
    );
    this.registerDomEvent(list, "dragend", () => this.endDrag());
    this.stopListening = this.player.onChange((state) =>
      this.renderListening(state),
    );
    this.refresh();
  }

  onunload(): void {
    this.stopListening?.();
  }

  /** The scene chosen in the saved layout; an unknown one opens the first scene. */
  setSelected(id: string | undefined): void {
    this.selectedId = id;
    this.refresh();
  }

  getSelected(): string | undefined {
    return this.selectedId;
  }

  /** The user left the tab or the page: the preview ends and a question is dropped. */
  leave(): void {
    this.player.leave();
    this.lastListenStatus = "idle";
    if (this.listenError) this.clearError();
    if (this.confirming) this.cancelDelete(false);
  }
  /** Draws again what the plugin owns: the scenes and the library. */
  refresh(): void {
    const els = this.els;
    if (!els) return;
    const ready = this.plugin.isSceneLibraryReady();
    const scenes = this.plugin.getCollections().scenes;
    const state = scenePanelState(scenes, this.selectedId, ready);
    if (state.kind === "none") {
      if (this.selectedId !== undefined) this.onSelect(undefined);
      this.selectedId = undefined;
      this.shownId = undefined;
      this.confirming = false;
      this.player.leave();
      els.body.hidden = true;
      els.empty.hidden = false;
      els.empty.setText(
        "No scene yet. Select a sound in the Library tab, then use Add to scene… and New scene.",
      );
      this.restoreFocus();
      return;
    }
    els.empty.hidden = true;
    els.body.hidden = false;
    const scene = state.scene;
    if (state.fellBack) {
      if (this.shownId !== undefined && !this.deleting) {
        this.announce(
          `The scene you had open no longer exists. Showing ${scene.name}.`,
        );
      }
      this.onSelect(scene.id);
    }
    this.selectedId = scene.id;
    const changed = this.shownId !== scene.id;
    if (changed) this.confirming = false;
    const playing = this.player.getState();
    if (
      playing.status !== "idle" &&
      (changed || !scene.paths.includes(playing.path))
    ) {
      this.player.leave();
    }
    this.shownId = scene.id;

    const signature = scenes
      .map((entry) => `${entry.id}:${entry.name}`)
      .join("|");
    if (signature !== this.selectSignature) {
      this.selectSignature = signature;
      els.select.empty();
      for (const entry of scenes) {
        els.select.createEl("option", { value: entry.id, text: entry.name });
      }
    }
    els.select.value = scene.id;
    const typing = els.name.ownerDocument.activeElement === els.name;
    if (changed || !typing) els.name.value = scene.name;

    els.add.hidden = !ready;
    els.confirm.hidden = !this.confirming;
    if (!els.confirm.hidden)
      els.confirmText.setText(this.confirmQuestion(scene));
    els.notice.hidden = ready;
    els.notice.setText(
      ready
        ? ""
        : "Library not loaded: the sounds cannot be checked, so adding, replacing, removing and listening are paused. Check the sound folder in the plugin settings.",
    );

    const rows = sceneRows(
      scene,
      (path) => this.plugin.sceneSoundExists(path),
      ready,
    );
    if (!this.pendingFocus) {
      const active = els.list.ownerDocument.activeElement as HTMLElement | null;
      const path = active?.closest<HTMLElement>("li[data-path]")?.dataset.path;
      const action = active?.dataset.action as RowAction | undefined;
      if (active && els.list.contains(active) && path !== undefined && action) {
        this.pendingFocus = { kind: "row", path, action };
      }
    }
    this.renderRows(scene.paths, rows, ready);
    this.renderListening(this.player.getState());
    this.restoreFocus();
  }

  private renderRows(
    paths: readonly string[],
    rows: readonly SceneRow[],
    ready: boolean,
  ): void {
    const els = this.els;
    if (!els) return;
    els.list.empty();
    this.listenButtons.clear();
    rows.forEach((row, index) => {
      const label = labelOf(row.path);
      const li = els.list.createEl("li", {
        cls: "bsb-pg-scene-row",
        attr: {
          "data-path": row.path,
          ...(rows.length > 1 ? { draggable: "true" } : {}),
        },
      });
      li.toggleClass("is-missing", row.missing);
      const text = li.createDiv({ cls: "bsb-pg-scene-label" });
      text.createSpan({ cls: "bsb-pg-scene-name", text: row.name });
      if (row.folder !== "") {
        text.createSpan({ cls: "bsb-pg-scene-folder", text: row.folder });
      }
      if (row.missing) {
        li.createEl("p", {
          cls: "bsb-pg-scene-missing",
          text: `This file is missing: ${row.path}. The sidebar skips it when it launches the scene. Replace it or remove it.`,
        });
      }
      const buttons = li.createDiv({ cls: "bsb-pg-scene-buttons" });
      if (ready && !row.missing) {
        const listen = this.rowButton(
          buttons,
          "listen",
          "Listen",
          `Listen to ${label}`,
          false,
        );
        this.listenButtons.set(row.path, listen);
      }
      this.rowButton(buttons, "up", "Up", `Move ${label} up`, index === 0);
      this.rowButton(
        buttons,
        "down",
        "Down",
        `Move ${label} down`,
        index === rows.length - 1,
      );
      if (!ready) return;
      if (row.missing) {
        this.rowButton(
          buttons,
          "replace",
          "Replace",
          `Replace ${label}`,
          false,
        );
      }
      if (canRemovePath(paths, row.path)) {
        this.rowButton(
          buttons,
          "remove",
          "Remove",
          `Remove ${label} from the scene`,
          false,
        );
      } else if (rows.length === 1) {
        buttons.createSpan({
          cls: "bsb-pg-lib-hint",
          text: "Last sound: delete the scene to remove it.",
        });
      }
    });
  }

  private rowButton(
    host: HTMLElement,
    action: RowAction,
    text: string,
    label: string,
    disabled: boolean,
  ): HTMLButtonElement {
    // An icon alone, named by aria-label and by a tooltip: three or four buttons fit on a row.
    const button = host.createEl("button", {
      cls: "bsb-pg-iconbtn",
      attr: {
        type: "button",
        "data-action": action,
        "aria-label": label,
        title: text,
        ...(disabled ? { disabled: "" } : {}),
      },
    });
    addIcon(button, ROW_ICONS[action]);
    return button;
  }

  private currentScene(): Scene | undefined {
    const state = scenePanelState(
      this.plugin.getCollections().scenes,
      this.selectedId,
      true,
    );
    return state.kind === "scene" ? state.scene : undefined;
  }

  private choose(id: string): void {
    this.selectedId = id;
    this.onSelect(id);
    this.confirming = false;
    this.player.leave();
    this.clearError();
    this.refresh();
  }
  private act(action: RowAction, path: string): void {
    const scene = this.currentScene();
    if (!scene) return;
    const name = labelOf(path);
    switch (action) {
      case "listen": {
        const state = this.player.getState();
        if (state.status !== "idle" && state.path === path && isActive(state)) {
          this.player.stop();
        } else {
          this.clearListenError();
          this.player.start(path);
        }
        return;
      }
      case "up":
      case "down": {
        const next = movePath(scene.paths, path, action === "up" ? -1 : 1);
        this.commit(
          scene,
          next,
          { kind: "row", path, action },
          moveAnnouncement(name, next.indexOf(path), next.length),
        );
        return;
      }
      case "remove": {
        const next = removePath(scene.paths, path);
        const at = Math.min(scene.paths.indexOf(path), next.length - 1);
        const neighbour = next[at];
        this.commit(
          scene,
          next,
          neighbour === undefined
            ? { kind: "add" }
            : { kind: "row", path: neighbour, action: "listen" },
          `${name} removed from ${scene.name}`,
        );
        return;
      }
      case "replace":
        this.openPicker("replace", path);
        return;
    }
  }

  /** Saves a new list of sounds for the scene; nothing is said as done unless the plugin took it. */
  private commit(
    scene: Scene,
    next: readonly string[],
    focus: FocusTarget,
    message: string,
  ): void {
    const same =
      next.length === scene.paths.length &&
      next.every((path, i) => path === scene.paths[i]);
    if (same) return;
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.showError(blocker);
      return;
    }
    this.clearError();
    this.pendingFocus = focus;
    if (!this.plugin.updateScenePaths(scene.id, next)) {
      this.pendingFocus = undefined;
      this.showError(
        "The scene could not be changed. Open the tab again and retry.",
      );
      return;
    }
    this.announce(message);
    this.restoreFocus();
  }

  private openPicker(mode: "add" | "replace", oldPath = ""): void {
    const scene = this.currentScene();
    if (!scene) return;
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.showError(blocker);
      return;
    }
    const back: FocusTarget =
      mode === "add"
        ? { kind: "add" }
        : { kind: "row", path: oldPath, action: "replace" };
    let handled = false;
    new SceneSoundPicker(this.plugin.app, this.plugin.getSceneSounds(), {
      placeholder:
        mode === "add"
          ? `Add a sound to ${scene.name}`
          : `Replace ${labelOf(oldPath)}`,
      exclude: scene.paths,
      onPick: (picked) => {
        handled = true;
        const current = this.currentScene();
        if (!current || current.id !== scene.id) {
          this.showError(
            "The scene changed while the window was open. Try again.",
          );
          this.pendingFocus = back;
          this.restoreFocus();
          return;
        }
        const added = mode === "add";
        if (
          !this.plugin.sceneSoundExists(picked) ||
          (!added && !current.paths.includes(oldPath))
        ) {
          this.showError(
            "The scene or the library changed while the window was open. Nothing was changed.",
          );
          this.pendingFocus = back;
          this.restoreFocus();
          return;
        }
        this.pendingFocus = back;
        this.commit(
          current,
          added
            ? addPath(current.paths, picked)
            : replacePath(current.paths, oldPath, picked),
          { kind: "row", path: picked, action: "listen" },
          added
            ? `${labelOf(picked)} added to ${current.name}`
            : `${labelOf(oldPath)} replaced by ${labelOf(picked)}`,
        );
        this.restoreFocus();
      },
      onDone: () => {
        if (handled) return;
        this.pendingFocus = back;
        this.restoreFocus();
      },
    }).open();
  }

  private confirmQuestion(scene: Scene): string {
    const count = scene.paths.length;
    return `Delete the scene “${scene.name}”? Its ${count} ${count === 1 ? "sound stays" : "sounds stay"} in your library. Its command only says the scene is gone until you restart Obsidian.`;
  }

  private askDelete(): void {
    const els = this.els;
    const scene = this.currentScene();
    if (!els || !scene) return;
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.showError(blocker);
      return;
    }
    this.clearError();
    this.confirming = true;
    els.confirmText.setText(this.confirmQuestion(scene));
    els.confirm.hidden = false;
    els.confirmYes.focus();
  }

  private cancelDelete(focusBack: boolean): void {
    const els = this.els;
    if (!els) return;
    this.confirming = false;
    els.confirm.hidden = true;
    if (focusBack) els.del.focus();
  }

  private confirmDelete(): void {
    const scene = this.currentScene();
    if (!scene) {
      this.cancelDelete(false);
      return;
    }
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.showError(blocker);
      this.cancelDelete(true);
      return;
    }
    this.clearError();
    const others = this.plugin.getCollections().scenes.length - 1;
    this.cancelDelete(false);
    this.pendingFocus = { kind: others > 0 ? "select" : "panel" };
    this.deleting = true;
    this.plugin.removeSceneById(scene.id);
    this.deleting = false;
    this.announce(`Scene “${scene.name}” deleted.`);
    this.restoreFocus();
  }

  private commitName(): void {
    const els = this.els;
    const scene = this.currentScene();
    if (!els || !scene) return;
    const typed = els.name.value.trim();
    if (typed === "") {
      this.showError("A scene needs a name.");
      els.name.value = scene.name;
      return;
    }
    const cleaned = cleanSceneName(typed, scene.name);
    if (cleaned === scene.name) {
      els.name.value = scene.name;
      this.clearError();
      return;
    }
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.showError(blocker);
      els.name.value = scene.name;
      return;
    }
    this.clearError();
    els.name.value = cleaned;
    this.plugin.renameSceneById(scene.id, cleaned);
    this.announce(
      `Scene renamed to ${cleaned}. Its Launch scene command shows the new name after the next start.`,
    );
  }
  private restoreFocus(): void {
    const els = this.els;
    const target = this.pendingFocus;
    if (!els || !target) return;
    this.pendingFocus = undefined;
    if (target.kind !== "row") {
      if (target.kind === "select") els.select.focus();
      else if (target.kind === "add") els.add.focus();
      else if (target.kind === "delete") els.del.focus();
      else els.empty.focus();
    } else {
      const row = Array.from(els.list.children).find(
        (li) => (li as HTMLElement).dataset.path === target.path,
      );
      const buttons = Array.from(
        row?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [],
      );
      const wanted: RowAction[] =
        target.action === "up"
          ? ["up", "down"]
          : target.action === "down"
            ? ["down", "up"]
            : [target.action];
      const pick =
        wanted
          .map((action) => buttons.find((b) => b.dataset.action === action))
          .find((b) => b !== undefined) ?? buttons[0];
      (pick ?? els.add).focus();
    }
  }

  private rowOf(event: Event): HTMLElement | null {
    return (
      (event.target as Element | null)?.closest<HTMLElement>("li[data-path]") ??
      null
    );
  }

  private onDragStart(event: DragEvent): void {
    const row = this.rowOf(event);
    const path = row?.dataset.path;
    if (!row || path === undefined) return;
    this.dragFrom = path;
    event.dataTransfer?.setData("application/x-bsb-scene-row", path);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    row.addClass("is-dragging");
  }

  private onDragOver(event: DragEvent): void {
    const row = this.rowOf(event);
    if (this.dragFrom === undefined || !row || !this.isOwnDrag(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    for (const li of Array.from(
      this.els?.list.querySelectorAll<HTMLElement>("li") ?? [],
    )) {
      li.toggleClass("is-drop-target", li === row);
    }
  }

  private onDrop(event: DragEvent): void {
    const from = this.isOwnDrag(event) ? this.dragFrom : undefined;
    const target = this.rowOf(event)?.dataset.path;
    this.endDrag();
    const scene = this.currentScene();
    if (from === undefined || target === undefined || !scene) return;
    event.preventDefault();
    const next = reorderPath(
      scene.paths,
      scene.paths.indexOf(from),
      scene.paths.indexOf(target),
    );
    this.commit(
      scene,
      next,
      { kind: "row", path: from, action: "up" },
      moveAnnouncement(labelOf(from), next.indexOf(from), next.length),
    );
  }

  private isOwnDrag(event: DragEvent): boolean {
    return (
      event.dataTransfer?.types.includes("application/x-bsb-scene-row") ?? false
    );
  }

  private endDrag(): void {
    this.dragFrom = undefined;
    for (const li of Array.from(
      this.els?.list.querySelectorAll<HTMLElement>("li") ?? [],
    )) {
      li.removeClass("is-dragging");
      li.removeClass("is-drop-target");
    }
  }

  private renderListening(state: PlaybackState): void {
    for (const [path, button] of this.listenButtons) {
      const active =
        state.status !== "idle" && state.path === path && isActive(state);
      const icon = button.querySelector<HTMLElement>(".bsb-pg-icon");
      if (icon) swapIcon(icon, active ? "square" : "play");
      button.setAttr("title", active ? "Stop" : "Listen");
      button.setAttr(
        "aria-label",
        `${active ? "Stop" : "Listen to"} ${labelOf(path)}`,
      );
    }
    const previous = this.lastListenStatus;
    this.lastListenStatus = state.status;
    if (
      state.status === "error" &&
      previous !== "error" &&
      this.listenButtons.has(state.path)
    ) {
      this.listenError = true;
      this.showError(state.message);
    }
  }

  private clearListenError(): void {
    if (!this.listenError) return;
    this.listenError = false;
    this.clearError();
  }

  private announce(text: string): void {
    this.els?.status.setText(text);
  }

  private showError(text: string): void {
    this.els?.error.setText(text);
  }

  private clearError(): void {
    this.listenError = false;
    this.els?.error.setText("");
  }
}

/** How a screen reader says a sound: the name, and the folder when it tells two sounds apart. */
function labelOf(path: string): string {
  const folder = soundFolder(path);
  return folder === "" ? soundName(path) : `${soundName(path)} in ${folder}`;
}
