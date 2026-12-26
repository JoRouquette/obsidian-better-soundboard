import tsparser from '@typescript-eslint/parser';
import { defineConfig } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

export default defineConfig([
  ...obsidianmd.configs.recommended,

  {
    files: ['**/*.ts', '**/*.mts'],
    languageOptions: {
      parser: tsparser,
      parserOptions: { project: './tsconfig.json' },

      globals: {
        // Browser globals
        window: 'readonly',
        document: 'readonly',
        Image: 'readonly',
        Audio: 'readonly',
        createImageBitmap: 'readonly',
        cancelAnimationFrame: 'readonly',

        // Node globals
        console: 'readonly',

        // Modern JS globals
        structuredClone: 'readonly',
      },
    },
  },

  {
    files: ['package.json'],
    rules: {
      // lint-staged is the project standard for formatting staged files at commit.
      'depend/ban-dependencies': [
        'error',
        { presets: ['native', 'microutilities', 'preferred'], allowed: ['lint-staged'] },
      ],
    },
  },

  {
    ignores: [
      'node_modules/**',
      '.stryker-tmp/**',
      'scripts/**',
      'dist/**',
      'build/**',
      'release/**',
      '**/*.min.js',
      'esbuild.config.mjs',
      'main.js',
    ],
  },
]);
