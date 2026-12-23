/**
 * Rules of the free fields of the plugin settings: a fade in milliseconds, the list of audio
 * extensions, a folder of the vault, a folder outside the vault. One function per field, used by
 * both renderings of the settings. A check never changes what is already saved: it only says
 * whether a typed or a saved value is acceptable. Pure functions: no DOM, no plugin.
 */

export type FieldCheck<T> =
  { ok: true; value: T } | { ok: false; message: string };

/** Longest fade accepted from a new entry, in milliseconds. */
export const MAX_FADE_MS = 30000;

/** The settings that are checked when the user leaves their field. */
export type CheckedKey =
  | "defaultFadeInMs"
  | "defaultFadeOutMs"
  | "stopAllFadeOutMs"
  | "extensions"
  | "folders"
  | "rootFolder"
  | "thumbnailFolderPath"
  | "externalSoundFolderPath";

export interface ActivityContext {
  soundLibraryLocation: "vault" | "external";
  thumbnailFolderEnabled: boolean;
}

/** A field counts only while it is shown: a hidden field is not reported as wrong, and its value is not probed on the disk. */
export function fieldIsActive(
  key: CheckedKey,
  context: ActivityContext,
): boolean {
  switch (key) {
    case "rootFolder":
      return context.soundLibraryLocation === "vault";
    case "externalSoundFolderPath":
      return context.soundLibraryLocation === "external";
    case "thumbnailFolderPath":
      return context.thumbnailFolderEnabled;
    default:
      return true;
  }
}

/** A whole number of milliseconds from 0 to 30 000. Spaces around it are ignored. */
export function validateFadeMs(raw: string): FieldCheck<number> {
  const text = raw.trim();
  if (text === "") {
    return {
      ok: false,
      message: "Type a number of milliseconds, for example 3000.",
    };
  }
  if (!/^\d+$/.test(text)) {
    return {
      ok: false,
      message: "Use digits only, for example 3000. No sign, no decimals.",
    };
  }
  const value = Number(text);
  if (value > MAX_FADE_MS) {
    return { ok: false, message: "At most 30 000 ms (30 seconds)." };
  }
  return { ok: true, value };
}

/** Audio extensions: lower case, no dot, no duplicate, at least one. Comma, space or semicolon separate them. */
export function validateExtensions(raw: string): FieldCheck<string[]> {
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const extension = part.replace(/^\.+/, "").toLowerCase();
    if (extension === "") continue;
    if (!/^[a-z0-9]{1,10}$/.test(extension)) {
      return {
        ok: false,
        message: `“${part}” is not an extension. Use letters and digits, for example mp3.`,
      };
    }
    if (!out.includes(extension)) out.push(extension);
  }
  if (out.length === 0) {
    return {
      ok: false,
      message: "Type at least one extension, for example mp3, ogg.",
    };
  }
  return { ok: true, value: out };
}

/** The old list of folders: comma separated, may be empty (it is only a fallback). */
export function parseFolderList(raw: string): FieldCheck<string[]> {
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const folder = part.trim();
    if (folder !== "" && !out.includes(folder)) out.push(folder);
  }
  return { ok: true, value: out };
}

/** A vault path as the vault writes it: forward slashes, no slash at either end. */
export function normalizeVaultPath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

/**
 * A folder of the vault. `exists` answers for a normalised path. With `allowEmpty`, an empty
 * value is accepted (the root folder may be empty: the old list of folders takes over).
 */
export function validateVaultFolder(
  raw: string,
  exists: (path: string) => boolean,
  allowEmpty: boolean,
): FieldCheck<string> {
  const text = raw.trim();
  if (text === "") {
    return allowEmpty
      ? { ok: true, value: "" }
      : { ok: false, message: "Type a folder path, for example Soundbar." };
  }
  if (
    /^[A-Za-z]:/.test(text) ||
    text.startsWith("/") ||
    text.startsWith("\\")
  ) {
    return {
      ok: false,
      message:
        "Use a path inside the vault, without a drive or a leading slash.",
    };
  }
  const path = normalizeVaultPath(text);
  if (path.split("/").some((segment) => segment === "..")) {
    return { ok: false, message: "A folder path cannot contain “..”." };
  }
  if (!exists(path)) {
    return {
      ok: false,
      message: `There is no folder “${path}” in this vault.`,
    };
  }
  return { ok: true, value: path };
}

/** A folder outside the vault: empty, or an absolute path. Whether it can be read is asked elsewhere. */
export function validateExternalPath(raw: string): FieldCheck<string> {
  const text = raw.trim();
  if (text === "") return { ok: true, value: "" };
  if ([...text].some((char) => char.charCodeAt(0) < 32)) {
    return { ok: false, message: "This path contains a control character." };
  }
  if (/^([A-Za-z]:[\\/]*|\/+)$/.test(text)) {
    return {
      ok: false,
      message: "Choose a folder, not a whole drive or the root of the disk.",
    };
  }
  if (text.split(/[\\/]+/).some((segment) => segment === "..")) {
    return { ok: false, message: "A folder path cannot contain “..”." };
  }
  if (!/^([A-Za-z]:[\\/]|\\\\|\/)/.test(text)) {
    return {
      ok: false,
      message: "Use an absolute path, for example D:\\TTRPG Audio.",
    };
  }
  return { ok: true, value: text };
}
