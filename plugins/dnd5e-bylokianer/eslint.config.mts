import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
  globalIgnores([
    'node_modules',
    'dist',
    'esbuild.config.mjs',
    'scripts',
    'versions.json',
    'main.js',
    'package.json',
    'tsconfig.json',
    'tsconfig.test.json',
  ]),
  {
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      parserOptions: {
        projectService: {
          allowDefaultProject: ['manifest.json'],
        },
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.json'],
      },
    },
  },
  ...obsidianmd.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: {
      // Off in the recommended config since 0.5.0; CLAUDE.md requires sentence case for UI text.
      'obsidianmd/ui/sentence-case': 'error',
      // Complexity and function length are errors since 2026-12-05 (code quality phase Q2: every
      // function is at or below them). New code splits into named parts instead of raising them.
      complexity: ['error', 18],
      'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
      // obsidianmd/regex-lookbehind catches `(?<=` only; iOS before 16.4 cannot parse `(?<!`
      // either, and one such literal stops the whole plugin from loading there.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[regex.pattern=/\\(\\?<[=!]/]',
          message: 'No lookbehind: iOS before 16.4 cannot parse it.',
        },
      ],
    },
  },
  {
    // Tests and tool configs run in Node, not in Obsidian.
    files: ['test/**/*.ts', 'vitest.config.ts', 'eslint.config.mts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parserOptions: {
        project: './tsconfig.test.json',
        projectService: false,
      },
    },
    rules: {
      // Tests read examples/vault from disk with Node; the plugin itself never does.
      'obsidianmd/no-nodejs-modules': 'off',
      'obsidianmd/hardcoded-config-path': 'off',
      // Popout windows, the reason for window.setTimeout, do not exist in Node.
      'obsidianmd/prefer-window-timers': 'off',
      // Test data holds verbatim SRD and note text, not UI copy.
      'obsidianmd/ui/sentence-case': 'off',
    },
  },
  {
    // The UI tests' stand-in for Obsidian builds createEl and friends itself on happy-dom, and hands
    // the renderers plain objects where Obsidian would pass a TFile.
    files: ['test/ui/**/*.ts'],
    rules: {
      'obsidianmd/prefer-create-el': 'off',
      'obsidianmd/no-tfile-tfolder-cast': 'off',
    },
  },
);
