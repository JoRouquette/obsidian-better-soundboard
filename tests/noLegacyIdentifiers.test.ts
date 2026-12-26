import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Garde-fou : les identifiants hérités du fork (préfixe ttrpg, classe TTRPGSoundboardPlugin, etc.)
// ont été remplacés par le préfixe bsb. Ils ne doivent pas réapparaître dans les sources.
const LEGACY = /ttrpg[-_]|TTRPGSoundboard|VIEW_TYPE_TTRPG|TTRPG Soundboard/i;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCANNED_DIRS = ['audio', 'ui', 'util', 'snippets', 'scripts', '.github'];
const SCANNED_FILES = ['main.ts', 'settings.ts', 'styles.css', 'manifest.json', 'package.json'];

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

describe('identifiants hérités du fork', () => {
  it("n'apparaissent plus dans les sources", () => {
    const files = [
      ...SCANNED_FILES.map((f) => join(ROOT, f)),
      ...SCANNED_DIRS.map((d) => join(ROOT, d))
        .filter((d) => existsSync(d))
        .flatMap(listFiles),
    ].filter((file) => existsSync(file));
    const offenders = files
      .filter((file) => LEGACY.test(readFileSync(file, 'utf8')))
      .map((file) => relative(ROOT, file));
    expect(offenders).toEqual([]);
  });
});
