import type { CheckedKey } from "../../util/settingsValidation";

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
    name: "External sound folder",
    desc: "Absolute desktop path to the shared audio library. The library reloads when you leave the field; use the reload audio list command after changing files outside Obsidian.",
    example: "D:\\TTRPG Audio",
    rule: "An absolute path: a drive letter, a network share or a path from the root. The folder must be readable.",
  },
  rootFolder: {
    name: "Root folder",
    desc: "Only subfolders under this folder are listed as options.",
    example: "Soundbar",
    rule: "A folder that exists in this vault. Empty is allowed: the old list of folders takes over.",
  },
  folders: {
    name: "Folders (legacy, comma separated)",
    desc: "Used only when the root folder is empty.",
    example: "TTRPG Sounds, Ambience",
    rule: "Folder names separated by commas. Empty is allowed.",
  },
  extensions: {
    name: "Allowed extensions",
    desc: "The kinds of audio files the library lists.",
    example: "mp3, ogg, wav, m4a, flac",
    rule: "Letters and digits, without a dot, in lower case. At least one. Separate them with commas or spaces.",
  },
  defaultFadeInMs: {
    name: "Fade in (ms)",
    desc: "How long a sound takes to reach its volume when it starts.",
    example: "3000",
    rule: "A whole number of milliseconds from 0 to 30 000. 0 means no fade.",
  },
  defaultFadeOutMs: {
    name: "Fade out (ms)",
    desc: "How long a sound takes to fade when you stop it.",
    example: "3000",
    rule: "A whole number of milliseconds from 0 to 30 000. 0 means no fade.",
  },
  stopAllFadeOutMs: {
    name: "Stop all fade out (ms)",
    desc: "Fade out of the Stop all button, kept short so that it cuts the sounds quickly.",
    example: "400",
    rule: "A whole number of milliseconds from 0 to 30 000. 0 means no fade.",
  },
  thumbnailFolderPath: {
    name: "Thumbnail folder path",
    desc: "Vault path to the folder containing thumbnails. When enabled, thumbnails are looked up only in this folder (by matching base filename).",
    example: "Soundbar/_thumbnails",
    rule: "A folder that exists in this vault. Checked only while the shared thumbnail folder is on.",
  },
};

/** The text under a field: its sentence and its example. */
export function fieldDescription(key: CheckedKey): string {
  const note = FIELD_NOTES[key];
  return `${note.desc} Example: ${note.example}.`;
}
