import { describe, expect, it } from "vitest";
import { IDLE } from "../util/isolatedPlayback";
import {
  MAX_NAME_LENGTH,
  MAX_PATH_LENGTH,
  isSoundBusy,
  validateSoundName,
  type NameContext,
} from "../util/renameSound";

const ctx = (over: Partial<NameContext> = {}): NameContext => ({
  currentName: "Rain.ogg",
  folderPath: "Sounds/Nature",
  siblingNames: ["Rain.ogg", "Wind.ogg", "notes.txt"],
  audioExtensions: ["mp3", "ogg", "wav", "m4a", "flac"],
  ...over,
});

const refused = (input: string, over: Partial<NameContext> = {}) => {
  const verdict = validateSoundName(input, ctx(over));
  expect(verdict.kind).toBe("refused");
  return verdict.kind === "refused" ? verdict : (undefined as never);
};

describe("validateSoundName : table de décision", () => {
  it("refuse un nom vide", () => {
    expect(refused("").message).toBe("The name is empty.");
  });

  it("refuse un nom fait d'espaces, dont l'espace insécable", () => {
    expect(refused("   ").reason).toBe("empty");
    expect(refused("\u00a0\u00a0").reason).toBe("empty");
  });

  it("ne fait rien quand le nom est identique à l'actuel", () => {
    expect(validateSoundName("Rain", ctx())).toEqual({ kind: "unchanged" });
  });

  it("traite le nom identique après suppression des espaces autour", () => {
    expect(validateSoundName("  Rain \u00a0", ctx())).toEqual({
      kind: "unchanged",
    });
  });

  it("compare en NFC : une saisie décomposée identique à l'actuel ne change rien", () => {
    const verdict = validateSoundName(
      "Cafe\u0301",
      ctx({ currentName: "Caf\u00e9.ogg", siblingNames: ["Caf\u00e9.ogg"] }),
    );
    expect(verdict).toEqual({ kind: "unchanged" });
  });

  it("range le nom en NFC dans le résultat", () => {
    const verdict = validateSoundName("Cafe\u0301 noir", ctx());
    expect(verdict).toEqual({
      kind: "ok",
      newName: "Caf\u00e9 noir.ogg",
      newPath: "Sounds/Nature/Caf\u00e9 noir.ogg",
    });
  });

  it("accepte un nom qui ne diffère que par la casse", () => {
    expect(validateSoundName("RAIN", ctx())).toEqual({
      kind: "ok",
      newName: "RAIN.ogg",
      newPath: "Sounds/Nature/RAIN.ogg",
    });
  });

  it.each(["/", "\\", ":", "*", "?", '"', "<", ">", "|"])(
    "refuse le caractère interdit %s et le liste",
    (char) => {
      const verdict = refused(`a${char}b`);
      expect(verdict.reason).toBe("forbidden-characters");
      expect(verdict.message).toContain('/ \\ : * ? " < > |');
    },
  );

  it.each(["#", "^", "[", "]"])(
    "refuse %s car il casse les liens d'Obsidian",
    (char) => {
      const verdict = refused(`a${char}b`);
      expect(verdict.reason).toBe("link-characters");
      expect(verdict.message).toContain("break Obsidian links");
    },
  );

  it("refuse un nom qui commence par un point", () => {
    expect(refused(".hidden").reason).toBe("leading-dot");
  });

  it("refuse . et ..", () => {
    expect(refused(".").reason).toBe("leading-dot");
    expect(refused("..").reason).toBe("leading-dot");
  });

  it("refuse un nom qui se termine par un point", () => {
    expect(refused("rain.").reason).toBe("trailing-dot");
  });

  it("refuse une extension audio de la liste des réglages", () => {
    const verdict = refused("rain.mp3");
    expect(verdict.reason).toBe("audio-extension");
    expect(verdict.message).toBe("The extension cannot be changed here.");
  });

  it("refuse l'extension audio en majuscules", () => {
    expect(refused("rain.MP3").reason).toBe("audio-extension");
  });

  it("accepte une extension qui n'est pas dans la liste des réglages", () => {
    expect(validateSoundName("rain.v2", ctx()).kind).toBe("ok");
  });

  it("accepte une liste d'extensions écrite avec des points", () => {
    const verdict = validateSoundName(
      "rain.mp3",
      ctx({ audioExtensions: [".mp3"] }),
    );
    expect(verdict.kind).toBe("refused");
  });

  it("refuse un nom déjà porté par un fichier du dossier, casse ignorée", () => {
    const verdict = refused("wind");
    expect(verdict.reason).toBe("duplicate");
    expect(verdict.message).toBe("A file already has this name.");
  });

  it("refuse un doublon écrit avec une autre forme Unicode", () => {
    const verdict = refused("Cafe\u0301", {
      siblingNames: ["Rain.ogg", "Caf\u00e9.ogg"],
    });
    expect(verdict.reason).toBe("duplicate");
  });

  it("exclut le fichier en cours de la recherche de doublon", () => {
    expect(validateSoundName("rain", ctx()).kind).toBe("ok");
  });

  it("accepte un autre texte et rend le chemin complet", () => {
    expect(validateSoundName("  Storm  ", ctx())).toEqual({
      kind: "ok",
      newName: "Storm.ogg",
      newPath: "Sounds/Nature/Storm.ogg",
    });
  });

  it("construit le chemin d'un fichier à la racine du coffre", () => {
    expect(validateSoundName("Storm", ctx({ folderPath: "" }))).toEqual({
      kind: "ok",
      newName: "Storm.ogg",
      newPath: "Storm.ogg",
    });
  });
});

describe("validateSoundName : noms réservés Windows", () => {
  it.each(["CON", "prn", "Aux", "NUL", "COM1", "com9", "LPT1", "lpt9"])(
    "refuse %s",
    (name) => {
      expect(refused(name).reason).toBe("reserved-name");
    },
  );

  it("refuse un nom réservé suivi d'une extension", () => {
    expect(refused("con.txt").reason).toBe("reserved-name");
    expect(refused("COM1.backup").reason).toBe("reserved-name");
  });

  it("refuse un nom réservé suivi d'espaces avant le point", () => {
    expect(refused("nul .x").reason).toBe("reserved-name");
  });

  it("accepte COM0, COM10 et un nom qui contient seulement le mot", () => {
    for (const name of ["COM0", "COM10", "LPT0", "console", "my con"]) {
      expect(validateSoundName(name, ctx()).kind).toBe("ok");
    }
  });
});

describe("validateSoundName : caractères invisibles", () => {
  it.each([
    "\u0000",
    "\u001f",
    "\u007f",
    "\u200b",
    "\u200d",
    "\u2060",
    "\ufeff",
  ])("refuse le caractère %j", (char) => {
    expect(refused(`a${char}b`).reason).toBe("invisible-characters");
  });

  it("refuse une espace insécable à l'intérieur du nom", () => {
    expect(refused("a\u00a0b").reason).toBe("invisible-characters");
  });

  it("refuse une tabulation à l'intérieur du nom", () => {
    expect(refused("a\tb").reason).toBe("invisible-characters");
  });
});

describe("validateSoundName : longueurs", () => {
  const longName = (total: number, extension = "ogg") =>
    "a".repeat(total - extension.length - 1);

  it("accepte un nom complet de 255 caractères", () => {
    expect(MAX_NAME_LENGTH).toBe(255);
    const verdict = validateSoundName(longName(255), ctx({ folderPath: "" }));
    expect(verdict.kind).toBe("ok");
  });

  it("refuse un nom complet de 256 caractères", () => {
    const verdict = refused(longName(256), { folderPath: "" });
    expect(verdict.reason).toBe("too-long");
  });

  it("compte l'extension dans la longueur du nom", () => {
    expect(
      validateSoundName(
        longName(255, "flac"),
        ctx({ folderPath: "", currentName: "x.flac" }),
      ).kind,
    ).toBe("ok");
    expect(
      refused(longName(256, "flac"), { folderPath: "", currentName: "x.flac" })
        .reason,
    ).toBe("too-long");
  });

  it("accepte un chemin complet de 255 caractères", () => {
    expect(MAX_PATH_LENGTH).toBe(255);
    const folder = "d".repeat(100);
    const name = "a".repeat(255 - folder.length - 1 - 4);
    expect(validateSoundName(name, ctx({ folderPath: folder })).kind).toBe(
      "ok",
    );
  });

  it("refuse un chemin complet de 256 caractères", () => {
    const folder = "d".repeat(100);
    const name = "a".repeat(255 - folder.length - 1 - 4 + 1);
    const verdict = refused(name, { folderPath: folder });
    expect(verdict.reason).toBe("path-too-long");
  });

  it("refuse même un nom court quand le dossier dépasse déjà la limite", () => {
    const folder = "d".repeat(300);
    expect(validateSoundName("a", ctx({ folderPath: folder })).kind).toBe(
      "refused",
    );
  });
});

describe("isSoundBusy", () => {
  const engine = (counts: Record<string, number>) => ({
    getPathInstanceCount: (path: string) => counts[path] ?? 0,
  });
  const noDock: readonly { path: string; state: string }[] = [];

  it("est libre quand rien ne joue", () => {
    expect(isSoundBusy("a.ogg", engine({}), noDock, IDLE)).toBe(false);
  });

  it("est occupé quand le moteur joue ou met en pause le son", () => {
    expect(isSoundBusy("a.ogg", engine({ "a.ogg": 1 }), noDock, IDLE)).toBe(
      true,
    );
  });

  it("ne confond pas avec un autre son du moteur", () => {
    expect(isSoundBusy("a.ogg", engine({ "b.ogg": 2 }), noDock, IDLE)).toBe(
      false,
    );
  });

  it("est occupé quand le dock le joue ou le met en pause", () => {
    expect(
      isSoundBusy(
        "a.ogg",
        engine({}),
        [{ path: "a.ogg", state: "playing" }],
        IDLE,
      ),
    ).toBe(true);
    expect(
      isSoundBusy(
        "a.ogg",
        engine({}),
        [{ path: "a.ogg", state: "paused" }],
        IDLE,
      ),
    ).toBe(true);
  });

  it("est libre quand la ligne du dock est arrêtée ou terminée", () => {
    expect(
      isSoundBusy(
        "a.ogg",
        engine({}),
        [{ path: "a.ogg", state: "stopped" }],
        IDLE,
      ),
    ).toBe(false);
    expect(
      isSoundBusy(
        "a.ogg",
        engine({}),
        [{ path: "a.ogg", state: "ended" }],
        IDLE,
      ),
    ).toBe(false);
  });

  it("est occupé pendant l'écoute isolée de la page, chargement compris", () => {
    expect(
      isSoundBusy("a.ogg", engine({}), noDock, {
        status: "playing",
        path: "a.ogg",
      }),
    ).toBe(true);
    expect(
      isSoundBusy("a.ogg", engine({}), noDock, {
        status: "loading",
        path: "a.ogg",
      }),
    ).toBe(true);
  });

  it("est libre quand l'écoute isolée porte sur un autre son ou en erreur", () => {
    expect(
      isSoundBusy("a.ogg", engine({}), noDock, {
        status: "playing",
        path: "b.ogg",
      }),
    ).toBe(false);
    expect(
      isSoundBusy("a.ogg", engine({}), noDock, {
        status: "error",
        path: "a.ogg",
        message: "x",
      }),
    ).toBe(false);
  });
});
