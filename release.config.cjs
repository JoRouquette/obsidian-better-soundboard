module.exports = {
  branches: ['main'],
  tagFormat: '${version}',
  plugins: [
    [
      '@semantic-release/commit-analyzer',
      {
        preset: 'conventionalcommits',
        releaseRules: [
          { breaking: true, release: 'major' },
          { type: 'feat', release: 'minor' },
          { type: 'fix', release: 'patch' },
          { type: 'hotfix', release: 'patch' },
          { type: 'perf', release: 'patch' },
          { type: 'refactor', release: 'patch' },
          { type: 'build', release: false },
          { type: 'ci', release: false },
          { type: 'docs', scope: 'readme', release: 'patch' },
          { type: 'style', release: false },
          { type: 'test', release: false },
          { type: 'chore', release: false },
        ],
      },
    ],
    [
      '@semantic-release/release-notes-generator',
      {
        preset: 'conventionalcommits',
        presetConfig: {
          // Tout type qui déclenche une release dans releaseRules doit figurer ici, sinon les notes de la release sont vides.
          types: [
            { type: 'feat', section: 'Features' },
            { type: 'fix', section: 'Bug Fixes' },
            { type: 'hotfix', section: 'Bug Fixes' },
            { type: 'perf', section: 'Performance Improvements' },
            { type: 'refactor', section: 'Refactoring' },
            { type: 'docs', section: 'Documentation' },
            { type: 'revert', section: 'Reverts' },
            { type: 'build', hidden: true },
            { type: 'ci', hidden: true },
            { type: 'style', hidden: true },
            { type: 'test', hidden: true },
            { type: 'chore', hidden: true },
          ],
        },
      },
    ],
    ['@semantic-release/changelog', { changelogFile: 'CHANGELOG.md' }],
    [
      '@semantic-release/exec',
      {
        prepareCmd: [
          'RELEASE_VERSION=${nextRelease.version} node scripts/sync-version.mjs',
          'pnpm run build',
        ].join(' && '),
      },
    ],
    [
      '@semantic-release/git',
      {
        assets: ['CHANGELOG.md', 'package.json', 'manifest.json', 'versions.json'],
        message: 'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}',
      },
    ],
    [
      '@semantic-release/github',
      {
        // Le PAT ne porte que Contents : pas de commentaires ni d'étiquettes sur les issues et PR.
        successComment: false,
        failComment: false,
        releasedLabels: false,
        assets: [
          { path: 'main.js', label: 'main.js' },
          { path: 'manifest.json', label: 'manifest.json' },
          { path: 'styles.css', label: 'styles.css' },
        ],
      },
    ],
  ],
};
