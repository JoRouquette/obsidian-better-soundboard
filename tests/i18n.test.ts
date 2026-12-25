import { afterEach, describe, expect, it } from "vitest";

import {
  bandName,
  reservedBandType,
  resolveLocale,
  setLocale,
  tr,
  trn,
} from "../i18n";
import { en, type TranslationKey } from "../i18n/en";
import { fr } from "../i18n/fr";
import { addBand, renameBand, sanitizeUserBands } from "../util/bands";
import { sanitizePersistedData } from "../util/persistedData";
import { freeSceneName } from "../util/sceneEdit";
import { validateBandName } from "../util/usageSettings";

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const keys = Object.keys(en) as TranslationKey[];

afterEach(() => setLocale("en"));

describe("names that depend on the language", () => {
  afterEach(() => setLocale("en"));

  it("numbers unnamed scenes in French and across languages", () => {
    const scene = (name: string) => ({ id: name, name, paths: [] });
    setLocale("fr");
    expect(freeSceneName([scene("Scène 1")])).toBe("Scène 2");
    expect(freeSceneName([scene("Scene 1"), scene("Scène 2")])).toBe("Scène 3");
  });

  it("lets a band keep a name that became reserved", () => {
    const bands = [
      { id: "b", name: "Musique", type: "music" as const, volume: 1 },
    ];
    expect(validateBandName(bands, "musique", "b").ok).toBe(true);
    expect(renameBand(bands, "b", "musique")[0]?.name).toBe("musique");
    expect(validateBandName(bands, "Ambiance", "b").ok).toBe(false);
  });
});

describe("dictionaries", () => {
  it("have the same keys", () => {
    expect(Object.keys(fr).sort()).toEqual([...keys].sort());
  });

  it("use the same placeholders in every language", () => {
    for (const key of keys) {
      expect([key, placeholders(fr[key])]).toEqual([
        key,
        placeholders(en[key]),
      ]);
    }
  });

  it("pair every .one with an .other, with the same placeholders", () => {
    const without = (text: string) =>
      placeholders(text).filter((name) => name !== "{count}");
    for (const [language, dictionary] of Object.entries({ en, fr })) {
      const names = Object.keys(dictionary);
      for (const name of names) {
        const one = /^(.*)\.one$/.exec(name)?.[1];
        const other = /^(.*)\.other$/.exec(name)?.[1];
        const mate =
          one !== undefined
            ? `${one}.other`
            : other !== undefined
              ? `${other}.one`
              : undefined;
        if (mate === undefined) continue;
        expect([language, name, names.includes(mate)]).toEqual([
          language,
          name,
          true,
        ]);
        const text = dictionary[name as TranslationKey];
        const matesText = dictionary[mate as TranslationKey];
        expect([language, name, without(text)]).toEqual([
          language,
          name,
          without(matesText),
        ]);
      }
    }
  });

  it("hold no empty text", () => {
    for (const key of keys) {
      expect([key, en[key].trim() === "", fr[key].trim() === ""]).toEqual([
        key,
        false,
        false,
      ]);
    }
  });
});

describe("language choice", () => {
  it("follows the system language only when asked to", () => {
    expect(resolveLocale("system", "fr")).toBe("fr");
    expect(resolveLocale("system", "fr-CA")).toBe("fr");
    expect(resolveLocale("system", "de")).toBe("en");
    expect(resolveLocale("en", "fr")).toBe("en");
    expect(resolveLocale("fr", "en")).toBe("fr");
  });

  it("changes the texts", () => {
    setLocale("fr");
    expect(tr("common.cancel")).toBe("Annuler");
    setLocale("system", "en-GB");
    expect(tr("common.cancel")).toBe("Cancel");
  });

  it("fills the placeholders once, and keeps the unknown ones", () => {
    expect(tr("rename.label", { name: "{max} $& a.mp3" })).toBe(
      "Rename {max} $& a.mp3",
    );
    expect(tr("rename.label")).toBe("Rename {name}");
  });

  it("counts with the rule of each language", () => {
    expect([0, 1, 2].map((n) => trn("count.sound", n))).toEqual([
      "0 sounds",
      "1 sound",
      "2 sounds",
    ]);
    setLocale("fr");
    expect([0, 1, 2].map((n) => trn("count.sound", n))).toEqual([
      "0 son",
      "1 son",
      "2 sons",
    ]);
  });
});

describe("default band names", () => {
  it("are translated on screen", () => {
    setLocale("fr");
    expect(bandName("music")).toBe("Musique");
  });

  it("cannot be taken by a new band, in any language", () => {
    expect(reservedBandType(" musique ")).toBe("music");
    expect(addBand([], "Musique")).toEqual([]);
    expect(addBand([], "Music")).toEqual([]);
  });

  it("do not drop a band already saved under a translated name", () => {
    setLocale("fr");
    const saved = [{ id: "band-1", name: "Musique", type: "music", volume: 1 }];
    expect(sanitizeUserBands(saved)).toEqual(saved);
  });
});

describe("saved language", () => {
  const defaults: { locale: string } = { locale: "system" };
  const read = (locale: unknown) =>
    sanitizePersistedData({ settings: { locale } }, defaults).settings.locale;

  it("keeps a known value and drops the others", () => {
    expect(read("fr")).toBe("fr");
    expect(read("de")).toBe("system");
    expect(read(3)).toBe("system");
  });
});
