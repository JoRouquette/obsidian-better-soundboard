import { isActive, type PlaybackState } from "./isolatedPlayback";
import { countNoteLinks, rewriteNoteLinks } from "./noteLinks";

/**
 * Rules for renaming a sound file from the page. Pure: no DOM, no Obsidian,
 * no audio engine. The page asks, this module answers.
 */

/** Longest file name accepted by the usual file systems, extension included. */
export const MAX_NAME_LENGTH = 255;
/** Longest path inside the vault, folders and name together. */
export const MAX_PATH_LENGTH = 255;

export interface NameContext {
  /** Current file name with its extension, for example "Rain.ogg". */
  currentName: string;
  /** Folder of the file, "" for the root of the vault. */
  folderPath: string;
  /** File names (extension included) found in the same folder, the file itself too. */
  siblingNames: readonly string[];
  /** Audio extensions of the plugin settings. */
  audioExtensions: readonly string[];
}

export type NameRefusal =
  | "empty"
  | "invisible-characters"
  | "leading-dot"
  | "forbidden-characters"
  | "link-characters"
  | "trailing-dot"
  | "audio-extension"
  | "reserved-name"
  | "too-long"
  | "path-too-long"
  | "duplicate";

export type NameVerdict =
  | { kind: "unchanged" }
  | { kind: "ok"; newName: string; newPath: string }
  | { kind: "refused"; reason: NameRefusal; message: string };

const FORBIDDEN = /[/\\:*?"<>|]/;
const LINK_BREAKERS = /[#^[\]]/;
/** Control characters, no-break space, zero-width characters and the byte order mark. */
function hasInvisibleCharacter(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      code <= 0x1f ||
      code === 0x7f ||
      code === 0xa0 ||
      (code >= 0x200b && code <= 0x200f) ||
      code === 0x2060 ||
      code === 0xfeff
    ) {
      return true;
    }
  }
  return false;
}
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export const FORBIDDEN_MESSAGE =
  'These characters are not allowed: / \\ : * ? " < > |';

function refuse(reason: NameRefusal, message: string): NameVerdict {
  return { kind: "refused", reason, message };
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot + 1) : "";
}

function stemOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/**
 * Checks what the user typed in the rename field. The rows are evaluated in
 * order, the first that matches decides. The file being renamed is left out
 * of the duplicate search, so a change of case alone is accepted.
 */
export function validateSoundName(
  input: string,
  ctx: NameContext,
): NameVerdict {
  const typed = input.normalize("NFC").trim();
  if (typed === "") return refuse("empty", "The name is empty.");

  const extension = extensionOf(ctx.currentName);
  const currentStem = stemOf(ctx.currentName).normalize("NFC");
  if (typed === currentStem) return { kind: "unchanged" };

  if (hasInvisibleCharacter(typed)) {
    return refuse(
      "invisible-characters",
      "The name contains an invisible character, a tab or a no-break space.",
    );
  }
  if (typed.startsWith(".")) {
    return refuse(
      "leading-dot",
      "A name cannot start with a dot (hidden file).",
    );
  }
  if (FORBIDDEN.test(typed))
    return refuse("forbidden-characters", FORBIDDEN_MESSAGE);
  if (LINK_BREAKERS.test(typed)) {
    return refuse(
      "link-characters",
      "The characters # ^ [ ] break Obsidian links.",
    );
  }
  if (typed.endsWith(".")) {
    return refuse("trailing-dot", "A name cannot end with a dot.");
  }

  const typedExtension = extensionOf(typed).toLowerCase();
  const known = ctx.audioExtensions.map((ext) =>
    ext.replace(/^\./, "").toLowerCase(),
  );
  if (typed.includes(".") && known.includes(typedExtension)) {
    return refuse("audio-extension", "The extension cannot be changed here.");
  }

  if (RESERVED.test(typed.split(".")[0].trim())) {
    return refuse("reserved-name", "This name is reserved by Windows.");
  }

  const newName = extension === "" ? typed : `${typed}.${extension}`;
  if (newName.length > MAX_NAME_LENGTH) {
    return refuse(
      "too-long",
      `The full name is longer than ${MAX_NAME_LENGTH} characters.`,
    );
  }

  const newPath =
    ctx.folderPath === "" ? newName : `${ctx.folderPath}/${newName}`;
  if (newPath.length > MAX_PATH_LENGTH) {
    return refuse(
      "path-too-long",
      `The full path would be longer than ${MAX_PATH_LENGTH} characters.`,
    );
  }

  const wanted = newName.toLowerCase();
  const taken = ctx.siblingNames.some(
    (name) =>
      name.normalize("NFC") !== ctx.currentName.normalize("NFC") &&
      name.normalize("NFC").toLowerCase() === wanted,
  );
  if (taken) return refuse("duplicate", "A file already has this name.");

  return { kind: "ok", newName, newPath };
}

/**
 * True while the sound runs anywhere: in the engine (playing, paused or
 * fading), in the dock (playing or paused) or in the isolated listening of
 * the page. A busy sound is never renamed.
 */
export function isSoundBusy(
  path: string,
  engine: { getPathInstanceCount(path: string): number },
  dock: readonly { path: string; state: string }[],
  isolated: PlaybackState,
): boolean {
  if (engine.getPathInstanceCount(path) > 0) return true;
  if (
    dock.some(
      (row) =>
        row.path === path &&
        (row.state === "playing" || row.state === "paused"),
    )
  ) {
    return true;
  }
  return isActive(isolated) && "path" in isolated && isolated.path === path;
}
// ===== Renaming, step by step =====

/** What the flow needs from the plugin. Injected, so tests use fakes. */
export interface RenameDeps {
  /** Engine, dock and isolated listening, read only. */
  isBusy(path: string): boolean;
  /** Obsidian's own rename: the vault then fires its rename event, which moves the preferences. */
  renameFile(oldPath: string, newPath: string): Promise<void>;
  /** Names of the JSON playlists that list the sound, read before the rename. */
  playlistsCiting(path: string): string[];
  /** Writes data.json now; false when the write failed. */
  persist(): Promise<boolean>;
  /** True when the file already has its new name although the rename reported an error. */
  movedAnyway(oldPath: string, newPath: string): boolean;
}

export type RenameOutcome =
  | { status: "busy" }
  | { status: "failed"; message: string }
  | {
      status: "renamed";
      newPath: string;
      /** JSON playlists that still name the old path: the user edits them. */
      playlists: string[];
      /** True when data.json could not be written after the rename. */
      persistFailed: boolean;
    };

export const BUSY_MESSAGE = "Stop this sound first.";

function describe(error: unknown): string {
  return error instanceof Error && error.message !== ""
    ? error.message
    : String(error);
}

/**
 * Renames a sound that the name rules accepted. A busy sound is refused
 * before anything else happens, so the engine and the dock are never touched.
 */
export async function renameSound(
  deps: RenameDeps,
  path: string,
  newPath: string,
): Promise<RenameOutcome> {
  if (deps.isBusy(path)) return { status: "busy" };
  let playlists: string[] = [];
  try {
    playlists = deps.playlistsCiting(path);
  } catch {
    // The warning about JSON playlists is lost, the rename itself goes on.
  }
  try {
    await deps.renameFile(path, newPath);
  } catch (error) {
    // Obsidian moves the file first, then updates the links: an error in the
    // second step must not hide a rename that took place.
    if (!deps.movedAnyway(path, newPath)) {
      return { status: "failed", message: describe(error) };
    }
  }
  let written = false;
  try {
    written = await deps.persist();
  } catch {
    written = false;
  }
  return { status: "renamed", newPath, playlists, persistFailed: !written };
}

/** What the flow needs to search and rewrite the notes of the vault. */
export interface NoteAccess {
  notePaths(): string[];
  read(path: string): Promise<string>;
  /** Atomic read-modify-write of one note. */
  process(path: string, change: (text: string) => string): Promise<void>;
}

export interface NoteHit {
  path: string;
  count: number;
}

const READ_BATCH = 25;

/** Notes that hold at least one button of the sound. A note that cannot be read is counted apart. */
export async function findNotesLinking(
  access: NoteAccess,
  path: string,
): Promise<{ hits: NoteHit[]; unreadable: number }> {
  const paths = access.notePaths();
  const hits: NoteHit[] = [];
  let unreadable = 0;
  for (let i = 0; i < paths.length; i += READ_BATCH) {
    const batch = paths.slice(i, i + READ_BATCH);
    const texts = await Promise.all(
      batch.map((notePath) =>
        Promise.resolve()
          .then(() => access.read(notePath))
          .catch(() => null),
      ),
    );
    texts.forEach((text, index) => {
      if (text === null) {
        unreadable++;
        return;
      }
      const count = countNoteLinks(text, path);
      if (count > 0) hits.push({ path: batch[index], count });
    });
  }
  return { hits, unreadable };
}

/** Rewrites the buttons of the given notes, one note at a time; a failure leaves the others going. */
export async function updateNotes(
  access: NoteAccess,
  hits: readonly NoteHit[],
  oldPath: string,
  newPath: string,
): Promise<{ updated: number; failed: string[] }> {
  let updated = 0;
  const failed: string[] = [];
  for (const hit of hits) {
    try {
      let count = 0;
      await access.process(hit.path, (text) => {
        const result = rewriteNoteLinks(text, oldPath, newPath);
        count = result.count;
        return result.text;
      });
      updated += count > 0 ? 1 : 0;
    } catch {
      failed.push(hit.path);
    }
  }
  return { updated, failed };
}
