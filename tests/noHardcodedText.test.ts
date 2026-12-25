import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Every text of the interface comes from the dictionaries of i18n/.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return walk(path);
    return path.endsWith(".ts") ? [path] : [];
  });

const FILES = [
  "main.ts",
  "settings.ts",
  ...["ui", "util", "audio"].flatMap(walk),
];

/** Calls whose first argument is shown to the user. */
const CALLS = new Set([
  "setName",
  "setDesc",
  "setTitle",
  "setText",
  "setPlaceholder",
  "setButtonText",
  "setTooltip",
  "appendText",
  "notify",
  "noticeOnce",
  "announce",
  "addOption",
  "Notice",
  "Error",
  "setTagError",
]);
/** Calls whose shown text is not the first argument: the position of the text. */
const TEXT_ARGUMENT = new Map<string, number>([
  ["addOption", 1],
  ["noticeOnce", 1],
  // speak(kind, text) says a text to a screen reader.
  ["speak", 1],
  // addIconLabel(host, icon, text), addHeading(host, level, icon, text), addHelp(host, summary, text).
  ["addIconLabel", 2],
  ["addHeading", 3],
]);
/** Properties whose value is shown to the user. */
const PROPERTIES = new Set([
  "text",
  "title",
  "label",
  "name",
  "desc",
  "heading",
  "message",
  "purpose",
  "placeholder",
  "aria-label",
  "description",
  "group",
  "alt",
]);
/** Element properties assigned with `=`. */
const ASSIGNED = new Set([
  "textContent",
  "innerText",
  "placeholder",
  "title",
  "alt",
  "ariaLabel",
]);

/** Not translated: the product name, data written to the vault, language names, internal errors. */
const ALLOWED = new Set([
  "Better Soundboard",
  "English",
  "Français",
  "System / Système",
  "no plugin folder",
  // Examples of what to type: the same in every language.
  "mp3, ogg, wav",
  "TTRPG Sounds",
  "Soundbar",
  "Soundbar/_thumbnails",
  "D:\\TTRPG Audio",
  // SVG attributes of util/iconSvg.ts: markup, not a text.
  'fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"',
]);

function literalText(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [
      // `{}` stands for a hole: it is neither a letter nor a space.
      [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(
        "{}",
      ),
      ...node.templateSpans.flatMap((s) => literalText(s.expression)),
    ];
  }
  if (ts.isConditionalExpression(node)) {
    return [...literalText(node.whenTrue), ...literalText(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    return [...literalText(node.left), ...literalText(node.right)];
  }
  return [];
}

/**
 * The texts that `code` writes for the user. `file` is only a name: a path under util/ also scans
 * the literals that a function returns. Declarations (`const x = "..."`) and returns only count
 * when the text holds a space, so that a key, a class or an icon name is left alone.
 * Limits: a text that goes through a variable declared without a literal, or that is built by
 * several calls, is not followed.
 */
export function scanShownTexts(file: string, code: string): string[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const report = (value: ts.Expression, needsSpace = false) => {
    for (const text of literalText(value)) {
      const clean = text.replace(/Better Soundboard:/g, "").trim();
      if (!/[A-Za-z]{2}/.test(clean) || ALLOWED.has(clean)) continue;
      if (needsSpace && !/\s/.test(clean)) continue;
      const { line } = source.getLineAndCharacterOfPosition(
        value.getStart(source),
      );
      found.push(`${file}:${line + 1} ${text}`);
    }
  };
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = node.expression;
      const name = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : callee.getText(source);
      const index = TEXT_ARGUMENT.get(name) ?? 0;
      const argument = node.arguments?.[index];
      if ((CALLS.has(name) || TEXT_ARGUMENT.has(name)) && argument) {
        report(argument);
      }
      // addHelp(host, summary, text): two texts.
      if (name === "addHelp") {
        for (const help of node.arguments?.slice(1, 3) ?? []) report(help);
      }
      if (name === "setAttr" || name === "setAttribute") {
        const [attribute, value] = node.arguments ?? [];
        if (
          attribute &&
          value &&
          ts.isStringLiteralLike(attribute) &&
          PROPERTIES.has(attribute.text)
        ) {
          report(value);
        }
      }
    }
    if (
      ts.isReturnStatement(node) &&
      node.expression &&
      file.startsWith("util/")
    ) {
      report(node.expression, true);
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      report(node.initializer, true);
    }
    if (ts.isPropertyAssignment(node)) {
      const key = node.name.getText(source).replace(/["']/g, "");
      if (PROPERTIES.has(key)) report(node.initializer);
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      ASSIGNED.has(node.left.name.text)
    ) {
      report(node.right);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const shownTexts = (file: string): string[] =>
  scanShownTexts(file, readFileSync(join(ROOT, file), "utf8"));

describe("interface texts", () => {
  it("are never written in the code", () => {
    expect(FILES.flatMap(shownTexts)).toEqual([]);
  });
});

describe("the scanner", () => {
  it.each([
    ["speak", 'speak("status", "Hello there");', 'speak("status", tr("a.b"));'],
    [
      "addIconLabel",
      'addIconLabel(host, "tag", "Hello there");',
      'addIconLabel(host, "tag", tr("a.b"));',
    ],
    [
      "addHeading",
      'addHeading(host, "h2", "tag", "Hello there");',
      'addHeading(host, "h2", "tag", tr("a.b"));',
    ],
    [
      "addHelp summary",
      'addHelp(host, "Hello there", tr("a.b"));',
      'addHelp(host, tr("a.b"), tr("c.d"));',
    ],
    [
      "addHelp text",
      'addHelp(host, tr("a.b"), "Hello there");',
      'addHelp(host, tr("a.b"), tr("c.d"));',
    ],
    [
      "addOption",
      'select.addOption("value", "Hello there");',
      'select.addOption("value", tr("a.b"));',
    ],
    [
      "noticeOnce",
      'noticeOnce("id", "Hello there");',
      'noticeOnce("id", tr("a.b"));',
    ],
    [
      "setTagError",
      'this.setTagError("Hello there");',
      'this.setTagError(tr("a.b"));',
    ],
  ])(
    "flags a literal at the position of %s, not a key or an icon",
    (_, bad, good) => {
      expect(scanShownTexts("ui/x.ts", bad)).toHaveLength(1);
      expect(scanShownTexts("ui/x.ts", good)).toEqual([]);
    },
  );

  it("flags a literal returned by a util function and a declared sentence", () => {
    const returned = 'export const f = () => { return "Hello there"; };';
    expect(scanShownTexts("util/x.ts", returned)).toHaveLength(1);
    expect(scanShownTexts("ui/x.ts", returned)).toEqual([]);
    expect(
      scanShownTexts("ui/x.ts", 'const note = "Hello there";'),
    ).toHaveLength(1);
  });

  it("leaves a key, a class or an icon name that holds no space", () => {
    expect(
      scanShownTexts("util/x.ts", 'function f() { return "idle"; }'),
    ).toEqual([]);
    expect(scanShownTexts("ui/x.ts", 'const cls = "bsb-pg-tag";')).toEqual([]);
  });
});
