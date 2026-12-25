import { en, type TranslationKey } from "./en";
import { fr } from "./fr";
import { TAG_TYPES, type TagType } from "../util/soundTags";

export type { TranslationKey } from "./en";
export type Locale = "en" | "fr";
export type LocaleSetting = "system" | Locale;
export type TranslationParams = Record<string, string | number>;

/** Keys that have a `.one` and a `.other` form. */
export type PluralKey = {
  [K in TranslationKey]: K extends `${infer Base}.one` ? Base : never;
}[TranslationKey];

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = { en, fr };

let current: Locale = "en";

export function resolveLocale(
  setting: LocaleSetting,
  systemLanguage: string,
): Locale {
  if (setting !== "system") return setting;
  return systemLanguage.toLowerCase().startsWith("fr") ? "fr" : "en";
}

export function setLocale(setting: LocaleSetting, systemLanguage = "en"): void {
  current = resolveLocale(setting, systemLanguage);
}

export function getLocale(): Locale {
  return current;
}

/** The text of a key in the current language. An unknown `{name}` stays as written. */
export function tr(key: TranslationKey, params?: TranslationParams): string {
  const text = DICTIONARIES[current][key] || en[key];
  if (!params) return text;
  // One pass: a value that itself holds braces is not replaced again.
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name)
      ? String(params[name])
      : match,
  );
}

/** A counted text. French keeps the singular for 0 and 1, English for 1 only. */
export function trn(
  key: PluralKey,
  count: number,
  params?: TranslationParams,
): string {
  const one = current === "fr" ? count < 2 : count === 1;
  return tr(`${key}.${one ? "one" : "other"}`, { count, ...params });
}

/** The text of a key in every language, to recognise a generated name. */
export function allTexts(
  key: TranslationKey,
  params: TranslationParams,
): string[] {
  const shown = current;
  const texts = (Object.keys(DICTIONARIES) as Locale[]).map((locale) => {
    current = locale;
    return tr(key, params);
  });
  current = shown;
  return texts;
}

/** Name of a default band on screen. The stored data keeps the type, never this text. */
export function bandName(type: TagType): string {
  return tr(`type.${type}`);
}

/** The default band a name belongs to, in any language: a user band cannot take it. */
export function reservedBandType(name: string): TagType | undefined {
  const lower = name.trim().toLowerCase();
  return TAG_TYPES.find((type) =>
    Object.values(DICTIONARIES).some(
      (dictionary) => dictionary[`type.${type}`].toLowerCase() === lower,
    ),
  );
}
