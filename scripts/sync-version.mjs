import fs from 'node:fs';
import path from 'node:path';

const next = process.env.RELEASE_VERSION;
const rootDir = process.cwd();

if (!next) {
  throw new Error('RELEASE_VERSION manquant');
}

// Une prerelease (ex. 1.5.0-alpha.1) contient un suffixe après '-'.
const isPrerelease = next.includes('-');

const stringifyJson = (value) => JSON.stringify(value, null, 2) + '\n';

const readJson = (relativePath) => {
  const filePath = path.join(rootDir, relativePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Fichier introuvable: ${relativePath}`);
  }
  try {
    return { filePath, value: JSON.parse(fs.readFileSync(filePath, 'utf8')) };
  } catch (error) {
    throw new Error(`JSON invalide dans ${relativePath}: ${error.message}`);
  }
};

const updateJson = (relativePath, updater) => {
  const parsed = readJson(relativePath);
  const updated = updater(parsed.value);
  fs.writeFileSync(parsed.filePath, stringifyJson(updated));
  console.log(`updated ${relativePath} -> ${next}`);
  return updated;
};

updateJson('package.json', (json) => ({ ...json, version: next }));

const manifest = updateJson('manifest.json', (json) => ({ ...json, version: next }));

if (!manifest.minAppVersion) {
  throw new Error('minAppVersion manquant dans manifest.json');
}

// manifest-beta.json : copie du manifeste en lockstep avec la version publiée,
// pour la diffusion des alpha via BRAT.
fs.writeFileSync(path.join(rootDir, 'manifest-beta.json'), stringifyJson({ ...manifest }));
console.log(`updated manifest-beta.json -> ${next}`);

// versions.json = compatibilité Obsidian, versions stables uniquement.
if (!isPrerelease) {
  updateJson('versions.json', (json) => {
    if (json === null || Array.isArray(json) || typeof json !== 'object') {
      throw new Error('versions.json doit être un objet JSON { [version]: minAppVersion }');
    }
    return { ...json, [manifest.version]: manifest.minAppVersion };
  });
}
