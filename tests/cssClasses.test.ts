import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Garde-fou du nettoyage du CSS : une classe bsb-* citée par un sélecteur de styles.css doit être
// posée par le code. Le sens inverse n'est pas testé : des classes servent de repère sans règle.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function listTs(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listTs(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

function read(files: string[]): string {
  return files.map((file) => readFileSync(file, "utf8")).join("\n");
}

/** Classes bsb-* des sélecteurs de styles.css (commentaires et déclarations exclus). */
function cssClasses(): Set<string> {
  const css = readFileSync(join(ROOT, "styles.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const found = new Set<string>();
  for (const block of css.matchAll(/([^{}]+)\{/g)) {
    const prelude = block[1];
    if (prelude.trim().startsWith("@")) continue;
    for (const match of prelude.matchAll(/\.(bsb-[\w-]+)/g))
      found.add(match[1]);
  }
  return found;
}

describe("classes de l'interface et styles.css", () => {
  const css = cssClasses();
  const all = read([
    join(ROOT, "main.ts"),
    join(ROOT, "settings.ts"),
    ...["ui", "util", "audio"].flatMap((dir) => listTs(join(ROOT, dir))),
  ]);

  it("lit des règles dans styles.css", () => {
    expect(css.size).toBeGreaterThan(50);
  });

  it("ne garde dans styles.css que des classes bsb-* posées par le code", () => {
    const dead = [...css].filter(
      (name) => !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(all),
    );
    expect(dead.sort()).toEqual([]);
  });
});
