import { describe, expect, it } from "vitest";

import { fr } from "../i18n/fr";

/** A plain space in one of these places lets the line break next to the punctuation mark. */
const BREAKABLE = / [:;!?»]|« /;

/** A list of forbidden characters is not punctuation: its plain spaces separate the symbols. */
const SYMBOL_LIST = '/ \\ : * ? " < > |';

describe("French punctuation", () => {
  it("never leaves a breakable space before : ; ! ? or inside quotation marks", () => {
    const offenders = Object.entries(fr)
      .filter(([, text]) => BREAKABLE.test(text.replace(SYMBOL_LIST, "")))
      .map(([key]) => key);
    expect(offenders).toEqual([]);
  });
});
