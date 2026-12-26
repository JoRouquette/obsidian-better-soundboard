import type { CheckedKey } from '../../util/settingsValidation';
import { tr } from '../../i18n';

/** What a field says about itself: one place, read by both renderings of the settings and by the help. */
export interface FieldNote {
  name: string;
  /** One sentence: what the field does. */
  desc: string;
  /** A value that works, shown under the sentence and in the help. */
  example: string;
  /** What the rule is, for the help. */
  rule: string;
}

export const FIELD_NOTES: Record<CheckedKey, FieldNote> = {
  externalSoundFolderPath: {
    get name() {
      return tr('note.externalFolder.name');
    },
    get desc() {
      return tr('note.externalFolder.desc');
    },
    example: 'D:\\TTRPG Audio',
    get rule() {
      return tr('note.externalFolder.rule');
    },
  },
  rootFolder: {
    get name() {
      return tr('note.rootFolder.name');
    },
    get desc() {
      return tr('note.rootFolder.desc');
    },
    example: 'Soundbar',
    get rule() {
      return tr('note.rootFolder.rule');
    },
  },
  folders: {
    get name() {
      return tr('note.folders.name');
    },
    get desc() {
      return tr('note.folders.desc');
    },
    example: 'TTRPG Sounds, Ambience',
    get rule() {
      return tr('note.folders.rule');
    },
  },
  extensions: {
    get name() {
      return tr('note.extensions.name');
    },
    get desc() {
      return tr('note.extensions.desc');
    },
    example: 'mp3, ogg, wav, m4a, flac',
    get rule() {
      return tr('note.extensions.rule');
    },
  },
  defaultFadeInMs: {
    get name() {
      return tr('note.fadeIn.name');
    },
    get desc() {
      return tr('note.fadeIn.desc');
    },
    example: '3000',
    get rule() {
      return tr('note.fade.rule');
    },
  },
  defaultFadeOutMs: {
    get name() {
      return tr('note.fadeOut.name');
    },
    get desc() {
      return tr('note.fadeOut.desc');
    },
    example: '3000',
    get rule() {
      return tr('note.fade.rule');
    },
  },
  stopAllFadeOutMs: {
    get name() {
      return tr('note.stopAll.name');
    },
    get desc() {
      return tr('note.stopAll.desc');
    },
    example: '400',
    get rule() {
      return tr('note.fade.rule');
    },
  },
  thumbnailFolderPath: {
    get name() {
      return tr('note.thumbPath.name');
    },
    get desc() {
      return tr('note.thumbPath.desc');
    },
    example: 'Soundbar/_thumbnails',
    get rule() {
      return tr('note.thumbPath.rule');
    },
  },
};

/** The text under a field: its sentence and its example. */
export function fieldDescription(key: CheckedKey): string {
  const note = FIELD_NOTES[key];
  return tr('note.descWithExample', { desc: note.desc, example: note.example });
}
