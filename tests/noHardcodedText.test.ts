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
]);

function literalText(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [
      [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(
        " ",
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

function shownTexts(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(ROOT, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: string[] = [];
  const report = (value: ts.Expression) => {
    for (const text of literalText(value)) {
      const clean = text.replace(/Better Soundboard:/g, "").trim();
      if (!/[A-Za-z]{2}/.test(clean) || ALLOWED.has(clean)) continue;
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
      // addOption(value, label) and noticeOnce(id, message): the second argument.
      const second = name === "addOption" || name === "noticeOnce";
      const argument = node.arguments?.[second ? 1 : 0];
      if (CALLS.has(name) && argument) report(argument);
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

describe("interface texts", () => {
  it("are never written in the code", () => {
    expect(FILES.flatMap(shownTexts)).toEqual([]);
  });
});
