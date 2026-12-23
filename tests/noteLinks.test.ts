import { describe, expect, it } from "vitest";
import { countNoteLinks, rewriteNoteLinks } from "../util/noteLinks";

const OLD = "Sounds/Rain.ogg";
const NEW = "Sounds/Storm.ogg";

describe("rewriteNoteLinks", () => {
  it("réécrit un bouton de note", () => {
    const result = rewriteNoteLinks(
      "[Rain](bsb-sound:Sounds/Rain.ogg)",
      OLD,
      NEW,
    );
    expect(result).toEqual({
      text: "[Rain](bsb-sound:Sounds/Storm.ogg)",
      count: 1,
    });
  });

  it("réécrit un bouton exclusif", () => {
    const result = rewriteNoteLinks(
      "[Rain](bsb-exclusive-sound:Sounds/Rain.ogg)",
      OLD,
      NEW,
    );
    expect(result).toEqual({
      text: "[Rain](bsb-exclusive-sound:Sounds/Storm.ogg)",
      count: 1,
    });
  });

  it("réécrit les deux schémas et plusieurs liens, dans une même note", () => {
    const text = [
      "Intro [a](bsb-sound:Sounds/Rain.ogg) et [b](bsb-exclusive-sound:Sounds/Rain.ogg).",
      "",
      "- [c](bsb-sound:Sounds/Rain.ogg)",
    ].join("\n");
    const result = rewriteNoteLinks(text, OLD, NEW);
    expect(result.count).toBe(3);
    expect(result.text).toBe(text.split("Rain.ogg").join("Storm.ogg"));
  });

  it("garde le titre du lien", () => {
    const result = rewriteNoteLinks(
      '[Rain](bsb-sound:Sounds/Rain.ogg "thumbs/rain.png")',
      OLD,
      NEW,
    );
    expect(result.text).toBe(
      '[Rain](bsb-sound:Sounds/Storm.ogg "thumbs/rain.png")',
    );
  });

  it("réécrit un chemin avec espaces, qui reçoit des chevrons", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:Sounds/My Rain.ogg)",
      "Sounds/My Rain.ogg",
      "Sounds/Big Storm.ogg",
    );
    expect(result).toEqual({
      text: "[x](<bsb-sound:Sounds/Big Storm.ogg>)",
      count: 1,
    });
  });

  it("réécrit un chemin entre chevrons", () => {
    const result = rewriteNoteLinks(
      "[x](<bsb-sound:Sounds/My Rain.ogg>)",
      "Sounds/My Rain.ogg",
      "Sounds/Big Storm.ogg",
    );
    expect(result.text).toBe("[x](<bsb-sound:Sounds/Big Storm.ogg>)");
  });

  it("réécrit la forme encodée et garde l'encodage", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:Sounds/My%20Rain.ogg)",
      "Sounds/My Rain.ogg",
      "Sounds/Big Storm é.ogg",
    );
    expect(result).toEqual({
      text: "[x](bsb-sound:Sounds/Big%20Storm%20%C3%A9.ogg)",
      count: 1,
    });
  });

  it("garde la barre oblique de tête", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:/Sounds/Rain.ogg)",
      OLD,
      NEW,
    );
    expect(result.text).toBe("[x](bsb-sound:/Sounds/Storm.ogg)");
  });

  it("n'interprète pas les motifs de remplacement du nouveau chemin", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:Sounds/Rain.ogg)",
      OLD,
      "Sounds/$&$1.ogg",
    );
    expect(result.text).toBe("[x](bsb-sound:Sounds/$&$1.ogg)");
  });

  it("traite un ancien chemin qui contient des caractères de motif", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:a+b(1).ogg)",
      "a+b(1).ogg",
      "c.ogg",
    );
    expect(result).toEqual({ text: "[x](bsb-sound:c.ogg)", count: 1 });
  });

  it("rend le texte tel quel et un compte nul quand rien ne correspond", () => {
    const text = "Rien ici [x](bsb-sound:Sounds/Wind.ogg)";
    const result = rewriteNoteLinks(text, OLD, NEW);
    expect(result.text).toBe(text);
    expect(result.count).toBe(0);
  });
});

describe("rewriteNoteLinks : nouveau chemin avec espace ou parenthèse", () => {
  it("met des chevrons quand le lien était écrit sans espace", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:Sounds/rain.ogg)",
      "Sounds/rain.ogg",
      "Sounds/heavy rain.ogg",
    );
    expect(result.text).toBe("[x](<bsb-sound:Sounds/heavy rain.ogg>)");
  });

  it("garde le titre après les chevrons ajoutés", () => {
    const result = rewriteNoteLinks(
      '[x](bsb-exclusive-sound:rain.ogg "thumb.png")',
      "rain.ogg",
      "heavy rain.ogg",
    );
    expect(result.text).toBe(
      '[x](<bsb-exclusive-sound:heavy rain.ogg> "thumb.png")',
    );
  });

  it("met des chevrons pour une parenthèse dans le nouveau nom", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:rain.ogg)",
      "rain.ogg",
      "rain (2).ogg",
    );
    expect(result.text).toBe("[x](<bsb-sound:rain (2).ogg>)");
  });

  it("ne double pas des chevrons déjà présents", () => {
    const result = rewriteNoteLinks(
      "[x](<bsb-sound:my rain.ogg>)",
      "my rain.ogg",
      "big rain.ogg",
    );
    expect(result.text).toBe("[x](<bsb-sound:big rain.ogg>)");
  });

  it("garde l'encodage d'un lien encodé", () => {
    const result = rewriteNoteLinks(
      "[x](bsb-sound:my%20rain.ogg)",
      "my rain.ogg",
      "big rain.ogg",
    );
    expect(result.text).toBe("[x](bsb-sound:big%20rain.ogg)");
  });

  it("traite plusieurs liens dont un seul demande des chevrons", () => {
    const result = rewriteNoteLinks(
      "[a](bsb-sound:rain.ogg) [b](<bsb-sound:rain.ogg>)",
      "rain.ogg",
      "big rain.ogg",
    );
    expect(result.text).toBe(
      "[a](<bsb-sound:big rain.ogg>) [b](<bsb-sound:big rain.ogg>)",
    );
  });
});

describe("rewriteNoteLinks : formes d'écriture", () => {
  it("réécrit un lien qui finit avec le texte", () => {
    expect(
      rewriteNoteLinks("(bsb-sound:A/Rain.ogg", "A/Rain.ogg", "A/Storm.ogg"),
    ).toEqual({
      text: "(bsb-sound:A/Storm.ogg",
      count: 1,
    });
  });

  it("réécrit un lien suivi d'une apostrophe ou de guillemets", () => {
    const text = "[a](bsb-sound:A/Rain.ogg'x') [b](bsb-sound:A/Rain.ogg\"x\")";
    expect(rewriteNoteLinks(text, "A/Rain.ogg", "A/Storm.ogg").count).toBe(2);
  });

  it("réécrit la forme encodée caractère par caractère, avec les séparateurs de dossier", () => {
    const result = rewriteNoteLinks(
      "[a](bsb-sound:My%20Dir/a%26b.ogg)",
      "My Dir/a&b.ogg",
      "My Dir/c&d.ogg",
    );
    expect(result).toEqual({
      text: "[a](bsb-sound:My%20Dir/c%26d.ogg)",
      count: 1,
    });
  });

  it("réécrit la forme encodée d'un dossier à un autre", () => {
    const result = rewriteNoteLinks(
      "[a](bsb-sound:My%20Dir/Rain.ogg)",
      "My Dir/Rain.ogg",
      "Other Dir/Rain.ogg",
    );
    expect(result.text).toBe("[a](bsb-sound:Other%20Dir/Rain.ogg)");
  });

  it("ne réécrit pas un lien dont le texte s'arrête en plein mot du chemin", () => {
    expect(
      rewriteNoteLinks("[a](bsb-sound:A/Rain.og", "A/Rain.ogg", "A/Storm.ogg")
        .count,
    ).toBe(0);
  });

  it("ne réécrit pas un schéma placé en début de texte, hors d'un lien", () => {
    expect(
      rewriteNoteLinks("bsb-sound:A/Rain.ogg", "A/Rain.ogg", "A/Storm.ogg")
        .count,
    ).toBe(0);
  });
});
describe("rewriteNoteLinks : liens voisins intacts (N1)", () => {
  const untouched = (text: string, oldPath = OLD) => {
    const result = rewriteNoteLinks(text, oldPath, NEW);
    expect(result.text).toBe(text);
    expect(result.count).toBe(0);
  };

  it("ne touche pas un chemin dont le nom commence pareil", () => {
    untouched("[x](bsb-sound:Sounds/Rain.ogg.bak)");
    untouched("[x](bsb-sound:Sounds/Rain.oggx)");
    untouched("[x](bsb-sound:Sounds/Rain.ogg2)");
  });

  it("ne touche pas un chemin dont le nom finit pareil", () => {
    untouched("[x](bsb-sound:Sounds/Big Rain.ogg)");
    untouched("[x](bsb-sound:Other/Sounds/Rain.ogg)");
  });

  it("ne touche pas le même fichier dans un autre dossier", () => {
    untouched("[x](bsb-sound:Other/Rain.ogg)", "Rain.ogg");
  });

  it("ne touche pas un chemin d'une autre casse", () => {
    untouched("[x](bsb-sound:sounds/rain.ogg)");
  });

  it("ne touche pas un lien externe", () => {
    untouched("[x](https://example.com/bsb-sound:Sounds/Rain.ogg)");
  });

  it("ne touche pas un texte qui n'est pas dans un lien", () => {
    untouched("voir bsb-sound:Sounds/Rain.ogg dans la note");
  });

  it("ne touche pas les liens de liste de lecture", () => {
    untouched("[x](bsb-playlist:Sounds/Rain.ogg#1-4)");
    untouched("[x](bsb-exclusive-playlist:Sounds/Rain.ogg)");
  });

  it("ne touche pas un lien Obsidian ordinaire vers le fichier", () => {
    untouched("![[Sounds/Rain.ogg]] et [[Sounds/Rain.ogg|pluie]]");
  });

  it("ne change que les liens du son quand la ligne en mélange plusieurs", () => {
    const text =
      "[a](bsb-sound:Sounds/Rain.ogg) [b](bsb-sound:Sounds/Wind.ogg) [c](bsb-sound:Sounds/Rain.ogg.bak)";
    const result = rewriteNoteLinks(text, OLD, NEW);
    expect(result.text).toBe(
      "[a](bsb-sound:Sounds/Storm.ogg) [b](bsb-sound:Sounds/Wind.ogg) [c](bsb-sound:Sounds/Rain.ogg.bak)",
    );
    expect(result.count).toBe(1);
  });
});

describe("countNoteLinks", () => {
  it("compte les liens du son, les deux schémas et les deux formes", () => {
    const text =
      "[a](bsb-sound:Sounds/My%20Rain.ogg) [b](bsb-exclusive-sound:Sounds/My Rain.ogg) [c](bsb-sound:Sounds/Other.ogg)";
    expect(countNoteLinks(text, "Sounds/My Rain.ogg")).toBe(2);
  });

  it("compte zéro sans lien", () => {
    expect(countNoteLinks("rien", OLD)).toBe(0);
  });

  it("est cohérent avec la réécriture", () => {
    const text =
      "[a](bsb-sound:Sounds/Rain.ogg) [b](bsb-sound:Sounds/Rain.ogg)";
    expect(countNoteLinks(text, OLD)).toBe(
      rewriteNoteLinks(text, OLD, NEW).count,
    );
  });
});
