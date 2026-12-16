module.exports = {
  branches: [{ name: 'main' }, { name: 'develop', prerelease: 'alpha' }],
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
    ['@semantic-release/release-notes-generator', { preset: 'conventionalcommits' }],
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
        assets: ['CHANGELOG.md', 'package.json', 'manifest.json', 'manifest-beta.json', 'versions.json'],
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
