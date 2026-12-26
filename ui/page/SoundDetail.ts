import { Component, Menu, Notice, setIcon } from 'obsidian';
import type BetterSoundboardPlugin from '../../main';
import type { TreeFile } from '../../util/libraryTree';
import { sceneOf } from '../../util/collections';
import { isListening, type PlaybackState } from '../../util/isolatedPlayback';
import { addPath } from '../../util/sceneEdit';
import {
  bandOptions,
  classificationHelp,
  normalizeClassification,
  parseDefaultBand,
} from '../../util/soundClassification';
import { tagPath, type SoundTag } from '../../util/soundTags';
import {
  addTagAndAssign,
  applyTagResult,
  buildOptions,
  defaultActiveIndex,
  describeSuggestions,
  optionName,
  pickOnEnter,
  removeTagId,
  type TagOption,
} from '../../util/tagField';
import { addIconLabel } from './icons';
import type IsolatedPlayer from './IsolatedPlayer';
import VolumeSlider from './VolumeSlider';
import { SceneNameModal } from '../sidebar/SceneNameModal';
import { formatBitrate, formatDay, formatSize } from '../../util/soundInfo';
import { getLocale, tr, trn } from '../../i18n';
import { DeleteSoundModal } from './DeleteSoundModal';
import type { DeleteRefusal } from '../../util/deleteSound';

let nextDetail = 0;

const INFO_FIELDS = [
  'duration',
  'format',
  'size',
  'bitrate',
  'modified',
  'scenes',
  'playlists',
] as const;
type InfoField = (typeof INFO_FIELDS)[number];

interface DetailElements {
  name: HTMLElement;
  path: HTMLElement;
  info: Record<InfoField, HTMLElement>;
  favorite: HTMLButtonElement;
  rename: HTMLButtonElement;
  remove: HTMLButtonElement;
  renameHint: HTMLElement;
  scene: HTMLButtonElement;
  sceneHint: HTMLElement;
  sceneStatus: HTMLElement;
  listen: HTMLButtonElement;
  listenIcon: HTMLElement;
  listenLabel: HTMLElement;
  listenStatus: HTMLElement;
  listenError: HTMLElement;
  tagPills: HTMLElement;
  tagInput: HTMLInputElement;
  tagList: HTMLElement;
  tagError: HTMLElement;
  tagStatus: HTMLElement;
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
  /** The file whose duration was asked for, so it is asked once. */
  private measured = '';
  /** A deletion is being prepared: a second click does nothing. */
  private preparingDeletion = false;
  private gone = false;
  private pillSignature = '';
  private optionSignature = '';
  private bandSignature = '';
  private options: TagOption[] = [];
  private listOpen = false;
  private activeIndex = -1;
  /** The pill that a first Backspace on an empty field has announced for removal. */
  private armedRemoval: string | undefined;
  private readonly speakTokens = { error: 0, status: 0 };
  private els: DetailElements | undefined;
  private stopListening: (() => void) | undefined;
  private wasActive = false;
  private readonly id = `bsb-pg-detail-${nextDetail++}`;

  constructor(
    private readonly host: HTMLElement,
    private readonly plugin: BetterSoundboardPlugin,
    private readonly player: IsolatedPlayer,
    private readonly onRename: (file: TreeFile) => void,
    private readonly onDeleted: () => void,
  ) {
    super();
  }

  onload(): void {
    const host = this.host;
    const name = host.createEl('h3', { cls: 'bsb-pg-lib-name' });
    const path = host.createEl('p', { cls: 'bsb-pg-lib-path' });

    const infoList = host.createEl('dl', { cls: 'bsb-pg-lib-info' });
    const info = {} as Record<InfoField, HTMLElement>;
    for (const field of INFO_FIELDS) {
      infoList.createEl('dt', { text: tr(`info.${field}`) });
      info[field] = infoList.createEl('dd');
    }

    const listenBox = host.createDiv({ cls: 'bsb-pg-lib-listen' });
    const listenRow = listenBox.createDiv({ cls: 'bsb-pg-lib-listenrow' });
    const listen = listenRow.createEl('button', {
      cls: 'bsb-pg-lib-listenbtn',
      attr: { type: 'button' },
    });
    const listenIcon = listen.createSpan({ cls: 'bsb-pg-lib-listenicon' });
    const listenLabel = listen.createSpan({ text: tr('common.listen') });
    const listenStatus = listenRow.createDiv({
      cls: 'bsb-pg-lib-listenstatus',
      attr: { role: 'status' },
    });
    const listenError = listenRow.createDiv({
      cls: 'bsb-pg-lib-listenerror',
      attr: { role: 'alert' },
    });
    // The listening volume is local and never saved: the preview follows the slider.
    const volume = new VolumeSlider(listenRow, {
      label: tr('detail.volume'),
      value01: this.player.getVolume(),
      onInput: (value) => this.player.setVolume(value),
    });
    this.addChild(volume);
    // The short line stays on screen. The keys are a tooltip on the button and a description for a screen reader.
    const previewNote = tr('detail.previewNote');
    const previewKeys = tr('detail.previewKeys');
    listenBox.createEl('p', {
      cls: 'bsb-pg-lib-hint',
      text: previewNote,
      attr: { id: `${this.id}-preview` },
    });
    listenBox.createEl('span', {
      cls: 'bsb-pg-sronly',
      text: previewKeys,
      attr: { id: `${this.id}-keys` },
    });
    listen.setAttr('aria-describedby', `${this.id}-preview ${this.id}-keys`);
    listen.setAttr('title', `${previewNote} ${previewKeys}`);

    const actions = host.createDiv({ cls: 'bsb-pg-lib-actions' });
    const favorite = actions.createEl('button', {
      cls: 'bsb-pg-lib-favorite',
      attr: { type: 'button', 'aria-pressed': 'false' },
    });
    addIconLabel(favorite, 'star', tr('detail.favorite'));

    const rename = actions.createEl('button', {
      cls: 'bsb-pg-lib-renamebtn',
      attr: { type: 'button' },
    });
    addIconLabel(rename, 'pencil', tr('common.rename'));
    const remove = actions.createEl('button', {
      cls: 'bsb-pg-lib-deletebtn',
      attr: { type: 'button' },
    });
    addIconLabel(remove, 'trash-2', tr('delete.confirm'));
    const renameHint = host.createEl('p', { cls: 'bsb-pg-lib-hint' });

    const scene = actions.createEl('button', {
      cls: 'bsb-pg-lib-scenebtn',
      attr: { type: 'button', 'aria-haspopup': 'menu' },
    });
    addIconLabel(scene, 'list-plus', tr('detail.addToScene'));
    const sceneHint = host.createEl('p', { cls: 'bsb-pg-lib-hint' });
    const sceneStatus = host.createDiv({
      cls: 'bsb-pg-lib-scenestatus',
      attr: { role: 'status' },
    });

    // Tags: the pills of the sound, then a combobox to add one (or to create it).
    const tags = host.createEl('fieldset', { cls: 'bsb-pg-lib-sorttags' });
    addIconLabel(tags.createEl('legend'), 'tag', tr('settings.tags'));
    const tagField = tags.createDiv({ cls: 'bsb-pg-tagfield' });
    const tagPills = tagField.createEl('ul', {
      cls: 'bsb-pg-tagpills',
      attr: { role: 'list', 'aria-label': tr('detail.tagsOfSound') },
    });
    const tagInput = tagField.createEl('input', {
      cls: 'bsb-pg-tagfield-input',
      type: 'text',
      attr: {
        role: 'combobox',
        'aria-label': tr('detail.addTag'),
        placeholder: tr('detail.addTag'),
        'aria-autocomplete': 'list',
        'aria-expanded': 'false',
        'aria-controls': `${this.id}-taglist`,
        autocomplete: 'off',
        spellcheck: 'false',
      },
    });
    const tagList = tags.createEl('ul', {
      cls: 'bsb-pg-tagsuggest',
      attr: {
        id: `${this.id}-taglist`,
        role: 'listbox',
        'aria-label': tr('detail.tagSuggestions'),
      },
    });
    tagList.hidden = true;
    const tagError = tags.createDiv({
      cls: 'bsb-pg-tagfield-error',
      attr: { id: `${this.id}-tagerror`, role: 'alert' },
    });
    const tagStatus = tags.createDiv({
      cls: 'bsb-pg-tagfield-status',
      attr: { role: 'status' },
    });

    const classify = host.createDiv({ cls: 'bsb-pg-lib-classify' });
    const band = this.createSelect(classify, tr('band.default'));
    const overwrite = this.createSelect(classify, tr('band.overwrite'));
    // The text depends on the chosen band, and says when a band no longer exists: it stays on screen.
    const help = classify.createEl('p', {
      cls: 'bsb-pg-lib-hint',
      attr: { id: `${this.id}-help` },
    });
    overwrite.setAttr('aria-describedby', `${this.id}-help`);

    this.els = {
      name,
      path,
      info,
      favorite,
      rename,
      remove,
      renameHint,
      scene,
      sceneHint,
      sceneStatus,
      listen,
      listenIcon,
      listenLabel,
      listenStatus,
      listenError,
      tagPills,
      tagInput,
      tagList,
      tagError,
      tagStatus,
      band,
      overwrite,
      help,
    };

    this.registerDomEvent(favorite, 'click', () => {
      if (this.file) this.plugin.toggleFavoritePath(this.file.path);
    });
    this.registerDomEvent(rename, 'click', () => {
      if (this.file) this.onRename(this.file);
    });
    this.registerDomEvent(remove, 'click', () => {
      if (this.file) void this.askDelete(this.file);
    });
    this.registerDomEvent(scene, 'click', () => this.openSceneMenu());
    this.registerDomEvent(listen, 'click', () => {
      if (!this.file) return;
      if (isListening(this.player.getState(), this.file.path)) this.player.stop();
      else this.player.start(this.file.path);
    });
    this.registerDomEvent(tagInput, 'input', () => {
      // The next keystroke silences the last announcement.
      this.armedRemoval = undefined;
      this.speak('status', '');
      this.setTagError('');
      this.listOpen = true;
      this.activeIndex = -1;
      this.renderSuggestions();
    });
    // The list opens on a click in the field, not on the focus: Tab through the field stays quiet.
    this.registerDomEvent(tagInput, 'click', () => this.openSuggestions());
    this.registerDomEvent(tagInput, 'keydown', (event) => this.onTagKeydown(event));
    this.registerDomEvent(tagInput, 'blur', () => {
      this.armedRemoval = undefined;
      this.closeSuggestions();
    });
    // The mouse must not take the focus from the field: a click on a line keeps typing possible.
    this.registerDomEvent(tagList, 'mousedown', (event) => event.preventDefault());
    this.registerDomEvent(tagList, 'click', (event) => {
      const line = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
      const option = this.options[Number(line?.dataset.index)];
      if (option) this.assignTag(optionName(option));
    });
    this.registerDomEvent(tagPills, 'click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tag-id]');
      const id = button?.dataset.tagId;
      if (id) this.removeTag(id);
    });
    this.registerDomEvent(band, 'change', () => this.writeBands());
    this.registerDomEvent(overwrite, 'change', () => this.writeBands());
    this.stopListening = this.player.onChange((state) => this.renderListening(state));
  }

  onunload(): void {
    this.gone = true;
    this.stopListening?.();
  }

  /** Shows a sound, or nothing. A sound that plays keeps playing. */
  show(file: TreeFile | undefined): void {
    if (file?.path !== this.file?.path) {
      this.wasActive = false;
      this.els?.sceneStatus.setText('');
      this.resetTagField();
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
    this.renderInfo(file.path);
    const favorite = this.plugin.getCollections().favorites.includes(file.path);
    els.favorite.setAttr('aria-pressed', String(favorite));
    els.favorite.toggleClass('is-active', favorite);
    els.listen.setAttr('aria-label', tr('detail.listenTo', { name: file.name }));
    els.rename.setAttr('aria-label', tr('rename.label', { name: file.name }));
    const blocker = this.plugin.getRenameBlocker(file.path);
    els.rename.hidden = blocker !== null;
    els.remove.hidden = blocker !== null;
    els.remove.setAttr('aria-label', tr('delete.label', { name: file.name }));
    els.renameHint.hidden = blocker === null;
    if (els.renameHint.textContent !== (blocker ?? '')) els.renameHint.setText(blocker ?? '');
    const inScenes = this.plugin.sceneSoundExists(file.path);
    els.scene.hidden = !inScenes;
    els.scene.setAttr('aria-label', tr('detail.addToSceneNamed', { name: file.name }));
    els.sceneHint.hidden = inScenes;
    const sceneHint = this.plugin.isSceneLibraryReady()
      ? tr('detail.cannotJoin')
      : tr('detail.notLoaded');
    if (els.sceneHint.textContent !== sceneHint) els.sceneHint.setText(sceneHint);
    this.renderTags(file.path);
    this.renderBands(file.path);
    this.renderListening(this.player.getState());
  }

  /** What the file says about itself, and where the sound is used. */
  private renderInfo(path: string): void {
    const els = this.els;
    if (!els) return;
    const locale = getLocale();
    const unknown = tr('info.unknown');
    const sound = this.plugin.getLibraryFile(path);
    const names = (list: readonly string[]) =>
      list.length > 0 ? list.join(', ') : tr('info.none');
    els.info.format.setText(sound?.extension.toUpperCase() || unknown);
    els.info.size.setText(formatSize(sound?.stat.size ?? 0, locale) || unknown);
    els.info.modified.setText(formatDay(sound?.stat.mtime ?? 0, locale) || unknown);
    els.info.scenes.setText(
      names(
        this.plugin
          .getCollections()
          .scenes.filter((scene) => scene.paths.includes(path))
          .map((scene) => scene.name),
      ),
    );
    els.info.playlists.setText(names(this.plugin.playlistsCitingPath(path)));

    const measured = sound ? `${path}|${sound.stat.mtime}|${sound.stat.size}` : '';
    if (measured === this.measured) return;
    this.measured = measured;
    els.info.duration.setText(unknown);
    els.info.bitrate.setText(unknown);
    if (!sound) return;
    this.plugin.requestDuration(sound, (seconds, text) => {
      // Another sound may be on screen by the time the file is read.
      if (this.measured !== measured) return;
      els.info.duration.setText(text || unknown);
      els.info.bitrate.setText(formatBitrate(sound.stat.size, seconds, locale) || unknown);
    });
  }

  /**
   * Says what the deletion touches, then asks. Reading the notes takes a while:
   * the question is dropped when the user has moved to another sound or left.
   */
  private async askDelete(file: TreeFile): Promise<void> {
    if (this.preparingDeletion) return;
    const refusal = this.plugin.getDeleteRefusal(file.path, this.player.getState());
    if (refusal !== null) {
      this.noticeRefusal(refusal, file.name);
      return;
    }
    this.preparingDeletion = true;
    this.say(tr('delete.checking'));
    let found: { hits: readonly { path: string }[]; unreadable: number };
    try {
      found = await this.plugin.findNotesLinkingSound(file.path);
    } finally {
      this.preparingDeletion = false;
    }
    this.say('');
    if (this.gone || this.file?.path !== file.path || !this.host.isShown()) return;
    const { hits, unreadable } = found;
    const mode = this.plugin.getTrashMode();
    const destination = {
      system: 'delete.toSystemTrash',
      local: 'delete.toVaultTrash',
      permanent: 'delete.permanent',
      unknown: 'delete.toTrashSetting',
    } as const;
    const lines = [file.path, tr(destination[mode])];
    const scenes = this.plugin
      .getCollections()
      .scenes.filter((scene) => scene.paths.includes(file.path))
      .map((scene) => scene.name);
    if (scenes.length > 0) lines.push(tr('delete.scenes', { names: scenes.join(', ') }));
    const playlists = this.plugin.playlistsCitingPath(file.path);
    if (playlists.length > 0) {
      lines.push(tr('delete.playlists', { names: playlists.join(', ') }));
    }
    if (hits.length > 0) lines.push(trn('delete.notes', hits.length));
    const buttonNotes = new Set(hits.map((hit) => hit.path));
    const linking = this.plugin
      .getNotesWithLinkTo(file.path)
      .filter((note) => !buttonNotes.has(note));
    if (linking.length > 0) lines.push(trn('delete.links', linking.length));
    if (unreadable > 0) lines.push(tr('delete.notesUnknown'));
    new DeleteSoundModal(this.plugin.app, {
      title: tr('delete.title', { name: file.name }),
      lines,
      onConfirm: () => void this.deleteFile(file),
    }).open();
  }

  private async deleteFile(file: TreeFile): Promise<void> {
    const outcome = await this.plugin.deleteSoundFile(file.path, this.player.getState());
    const name = file.name;
    switch (outcome.status) {
      case 'deleted':
        new Notice(tr(outcome.saved ? 'delete.done' : 'delete.doneNotSaved', { name }));
        this.onDeleted();
        return;
      case 'failed':
        new Notice(tr('delete.failed', { name, message: outcome.message }));
        return;
      default:
        this.noticeRefusal(outcome.status, name);
    }
  }

  private noticeRefusal(refusal: DeleteRefusal, name: string): void {
    switch (refusal) {
      case 'playing':
        new Notice(tr('delete.playing', { name }));
        return;
      case 'docked':
        new Notice(tr('delete.docked', { name }));
        return;
      case 'gone':
        new Notice(tr('rename.fileGone'));
        return;
      case 'blocked':
        new Notice(tr('notice.writeBlockedShort'));
    }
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
      item.setTitle(tr('detail.newScene')).onClick(() => this.addToNewScene(file)),
    );
    const rect = els.scene.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom }, els.scene.ownerDocument);
  }

  private addToScene(id: string, file: TreeFile): void {
    const blocker = this.plugin.getSceneWriteBlocker();
    const scene = sceneOf(this.plugin.getCollections().scenes, id);
    if (blocker !== null) {
      this.say(blocker);
    } else if (!scene) {
      this.say(tr('detail.sceneGone'));
    } else if (this.plugin.updateScenePaths(id, addPath(scene.paths, file.path))) {
      this.say(tr('detail.added', { name: file.name, scene: scene.name }));
    } else {
      this.say(tr('detail.addFailed'));
    }
  }

  private addToNewScene(file: TreeFile): void {
    const blocker = this.plugin.getSceneWriteBlocker();
    if (blocker !== null) {
      this.say(blocker);
      return;
    }
    new SceneNameModal(this.plugin.app, {
      title: tr('detail.newScene'),
      name: '',
      submitLabel: tr('common.save'),
      onSubmit: (name) => this.createSceneWith(name, file),
    }).open();
  }

  private createSceneWith(name: string, file: TreeFile): void {
    const created = this.plugin.createSceneWith(name, file.path);
    this.say(
      created
        ? tr('detail.addedToNew', { name: file.name, scene: created.name })
        : (this.plugin.getSceneWriteBlocker() ?? tr('detail.createFailed')),
    );
  }

  private say(text: string): void {
    this.els?.sceneStatus.setText(text);
  }
  private createSelect(host: HTMLElement, label: string): HTMLSelectElement {
    const wrap = host.createEl('label', { cls: 'bsb-pg-lib-field' });
    wrap.createSpan({ text: label });
    return wrap.createEl('select');
  }

  // ===== Tags =====

  /** The tags of a sound that still exist, in the order the user gave them. */
  private assignedTags(path: string): SoundTag[] {
    const known = new Map(this.plugin.getSoundTags().map((t) => [t.id, t]));
    return this.plugin
      .getTagIdsForPath(path)
      .map((id) => known.get(id))
      .filter((tag): tag is SoundTag => tag !== undefined);
  }

  private renderTags(path: string): void {
    const els = this.els;
    if (!els) return;
    const assigned = this.assignedTags(path);
    els.tagPills.hidden = assigned.length === 0;
    const all = this.plugin.getSoundTags();
    const signature = `${path}|${assigned.map((t) => `${t.id}:${tagPath(all, t.id)}`).join('|')}`;
    if (signature !== this.pillSignature) {
      this.pillSignature = signature;
      const active = els.tagPills.doc.activeElement;
      const focusedId = els.tagPills.contains(active)
        ? (active as HTMLElement).dataset.tagId
        : undefined;
      els.tagPills.empty();
      for (const tag of assigned) {
        const pill = els.tagPills.createEl('li', { cls: 'bsb-pg-tagpill' });
        pill.createSpan({
          cls: 'bsb-pg-tagpill-name',
          text: tagPath(all, tag.id),
        });
        const remove = pill.createEl('button', {
          cls: 'bsb-pg-tagpill-remove',
          attr: {
            type: 'button',
            'aria-label': tr('detail.removeTag', { name: tag.name }),
            'data-tag-id': tag.id,
          },
        });
        setIcon(remove.createSpan({ attr: { 'aria-hidden': 'true' } }), 'x');
      }
      // A pill that is redrawn must not take the focus with it.
      if (focusedId !== undefined) {
        const same = Array.from(
          els.tagPills.querySelectorAll<HTMLElement>('button[data-tag-id]'),
        ).find((button) => button.dataset.tagId === focusedId);
        (same ?? els.tagInput).focus();
      }
    }
    this.renderSuggestions();
  }

  private renderSuggestions(): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    this.options = this.listOpen
      ? buildOptions(
          this.plugin.getSoundTags(),
          this.plugin.getTagIdsForPath(file.path),
          els.tagInput.value,
        )
      : [];
    const open = this.options.length > 0;
    // The first line is active as soon as there is a list, so that Enter takes it.
    if (!open) this.activeIndex = -1;
    else if (this.activeIndex < 0 || this.activeIndex >= this.options.length)
      this.activeIndex = defaultActiveIndex(this.options);
    els.tagList.hidden = !open;
    els.tagInput.setAttr('aria-expanded', String(open));
    const signature = this.options
      .map(
        (o) =>
          `${o.kind}:${o.kind === 'tag' ? tagPath(this.plugin.getSoundTags(), o.tag.id) : ''}:${optionName(o)}`,
      )
      .join('|');
    if (signature !== this.optionSignature) {
      this.optionSignature = signature;
      els.tagList.empty();
      this.options.forEach((option, index) => {
        const line = els.tagList.createEl('li', {
          cls: 'bsb-pg-tagsuggest-item',
          attr: {
            id: `${this.id}-tagopt-${index}`,
            role: 'option',
            'data-index': String(index),
          },
        });
        line.createSpan({
          text:
            option.kind === 'create'
              ? tr('detail.createTag', { name: option.name })
              : tagPath(this.plugin.getSoundTags(), option.tag.id),
        });
        line.toggleClass('is-create', option.kind === 'create');
      });
      // The status line tells how many lines the list has each time it opens or changes.
      if (this.listOpen && (open || els.tagInput.value.trim() !== ''))
        this.speak('status', describeSuggestions(this.options.length));
    }
    Array.from(els.tagList.children).forEach((line, index) => {
      const selected = index === this.activeIndex;
      line.setAttr('aria-selected', String(selected));
      line.toggleClass('is-active', selected);
    });
    if (open) {
      els.tagInput.setAttr('aria-activedescendant', `${this.id}-tagopt-${this.activeIndex}`);
    } else {
      els.tagInput.removeAttribute('aria-activedescendant');
    }
  }

  private openSuggestions(): void {
    if (this.listOpen) return;
    this.listOpen = true;
    this.activeIndex = -1;
    this.renderSuggestions();
  }

  private closeSuggestions(): void {
    this.listOpen = false;
    this.activeIndex = -1;
    this.renderSuggestions();
  }

  private resetTagField(): void {
    const els = this.els;
    if (!els) return;
    els.tagInput.value = '';
    this.armedRemoval = undefined;
    this.speak('status', '');
    this.setTagError('');
    this.closeSuggestions();
  }

  /**
   * Sets the text of a live region. A screen reader announces a region each time its text is set,
   * so the same text a second time is cleared first and set again at the next tick, or it would
   * stay silent. A newer call cancels the pending one.
   */
  private speak(kind: 'error' | 'status', text: string): void {
    const els = this.els;
    if (!els) return;
    const region = kind === 'error' ? els.tagError : els.tagStatus;
    const token = ++this.speakTokens[kind];
    if (text !== '' && region.getText() === text) {
      region.setText('');
      window.setTimeout(() => {
        if (token === this.speakTokens[kind]) region.setText(text);
      }, 50);
    } else if (region.getText() !== text) {
      region.setText(text);
    }
  }

  private setTagError(text: string): void {
    const els = this.els;
    if (!els) return;
    this.speak('error', text);
    if (text === '') els.tagInput.removeAttribute('aria-invalid');
    else els.tagInput.setAttr('aria-invalid', 'true');
  }

  private onTagKeydown(event: KeyboardEvent): void {
    const els = this.els;
    if (!els || event.isComposing) return;
    if (event.key !== 'Backspace') this.armedRemoval = undefined;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const wasOpen = this.listOpen;
        this.listOpen = true;
        if (!wasOpen) this.activeIndex = -1;
        this.renderSuggestions();
        const count = this.options.length;
        if (count === 0) return;
        if (!wasOpen) {
          if (step < 0) this.activeIndex = count - 1;
        } else {
          this.activeIndex = (this.activeIndex + step + count) % count;
        }
        this.renderSuggestions();
        break;
      }
      case 'Enter': {
        event.preventDefault();
        const pick = pickOnEnter(this.options, this.activeIndex, els.tagInput.value);
        if (pick.kind === 'assign') this.assignTag(pick.name);
        break;
      }
      case 'Escape':
        // Escape closes the list; a second one clears the field. An idle field leaves Escape alone.
        if (this.listOpen) {
          event.preventDefault();
          event.stopPropagation();
          this.closeSuggestions();
        } else if (els.tagInput.value !== '') {
          event.preventDefault();
          event.stopPropagation();
          els.tagInput.value = '';
          this.setTagError('');
        }
        break;
      case 'Backspace': {
        // A key that is held must never empty the pills: only a fresh press counts.
        if (els.tagInput.value !== '' || !this.file) break;
        const last = this.assignedTags(this.file.path).pop();
        if (!last) break;
        event.preventDefault();
        if (event.repeat) break;
        if (this.armedRemoval === last.id) {
          this.armedRemoval = undefined;
          this.removeTag(last.id);
        } else {
          this.armedRemoval = last.id;
          this.speak('status', tr('detail.backspaceAgain', { name: last.name }));
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * Gives the sound the tag of this name, and creates the tag when it does not exist. The write
   * blocker is asked first, so nothing is written when it says no. A change is up to two writes
   * (the tags, then the tags of the sound): if one throws, applyTagResult puts the state of
   * before back, so a tag that the sound does not carry is never reported as added.
   */
  private assignTag(name: string): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    const blocker = this.plugin.getWriteBlocker();
    if (blocker !== null) {
      this.setTagError(blocker);
      return;
    }
    const tags = this.plugin.getSoundTags();
    const ids = this.plugin.getTagIdsForPath(file.path);
    const result = addTagAndAssign(tags, ids, name);
    if (!result.ok) {
      this.setTagError(result.error);
      return;
    }
    const label = result.tags.find((tag) => tag.id === result.tagId)?.name ?? name.trim();
    const already = !result.created && ids.includes(result.tagId);
    const saved = applyTagResult(this.plugin, file.path, { tags, ids }, result, (error) =>
      console.error('Better Soundboard: tag write failed', error),
    );
    if (!saved) {
      this.setTagError(tr('detail.tagNotSaved', { name: label }));
      return;
    }
    els.tagInput.value = '';
    this.setTagError('');
    this.speak(
      'status',
      already ? tr('detail.tagAlready', { name: label }) : tr('detail.tagAdded', { name: label }),
    );
    this.closeSuggestions();
    this.renderTags(file.path);
    els.tagInput.focus();
  }

  private removeTag(tagId: string): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    const blocker = this.plugin.getWriteBlocker();
    if (blocker !== null) {
      this.setTagError(blocker);
      return;
    }
    const label = this.plugin.getSoundTags().find((tag) => tag.id === tagId)?.name;
    this.plugin.setTagIdsForPath(
      file.path,
      removeTagId(this.plugin.getTagIdsForPath(file.path), tagId),
    );
    this.setTagError('');
    this.speak(
      'status',
      label === undefined ? tr('detail.tagRemoved') : tr('detail.tagRemovedNamed', { name: label }),
    );
    this.renderTags(file.path);
    els.tagInput.focus();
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
        els.band.createEl('option', {
          value: option.value,
          text: option.label,
        });
      }
      els.overwrite.empty();
      for (const option of options.overwrites) {
        els.overwrite.createEl('option', {
          value: option.value,
          text: option.label,
        });
      }
    }
    const { band, overwrite } = this.plugin.getBandsForPath(path);
    els.band.value = band ?? 'effect';
    els.overwrite.value = overwrite ?? '';
    if (els.overwrite.value !== (overwrite ?? '')) els.overwrite.value = '';
    els.help.setText(classificationHelp(overwrite, userBands));
  }

  private writeBands(): void {
    const els = this.els;
    if (!els || !this.file) return;
    const next = normalizeClassification(
      {
        band: parseDefaultBand(els.band.value),
        overwrite: els.overwrite.value === '' ? undefined : els.overwrite.value,
      },
      this.plugin.getUserBands(),
    );
    this.plugin.setBandsForPath(this.file.path, next.band, next.overwrite);
  }

  private renderListening(state: PlaybackState): void {
    const els = this.els;
    const file = this.file;
    if (!els || !file) return;
    const mine = state.status !== 'idle' && state.path === file.path;
    const active = isListening(state, file.path);
    const icon = active ? 'square' : 'play';
    if (els.listenIcon.dataset.icon !== icon) {
      els.listenIcon.dataset.icon = icon;
      setIcon(els.listenIcon, icon);
    }
    els.listenLabel.setText(active ? tr('common.stop') : tr('common.listen'));
    els.listen.setAttr(
      'aria-label',
      `${active ? tr('common.stop') : tr('common.listenToShort')} ${file.name}`,
    );
    // Stop, or the end of the sound, is said: a button that changes its name is not announced.
    let status = '';
    if (active) {
      this.wasActive = true;
      status = state.status === 'loading' ? tr('detail.loading') : tr('detail.playing');
    } else if (mine) {
      this.wasActive = false;
    } else if (this.wasActive) {
      status = tr('detail.stopped');
    }
    const error = mine && state.status === 'error' ? state.message : '';
    // A screen reader announces a live region each time its text is set.
    if (els.listenStatus.getText() !== status) els.listenStatus.setText(status);
    if (els.listenError.getText() !== error) els.listenError.setText(error);
  }
}
