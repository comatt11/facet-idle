// Import boundaries between the four packages are enforced here.
// Allowed dependency direction (see docs/design.md, "Tech stack and architecture"):
//   content      -> nothing
//   engine       -> content
//   persistence  -> engine, content
//   ui           -> engine, persistence, content
// Anything else is an error. Threads must not weaken these zones.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import globals from 'globals';

const zone = (target, from, message) => ({ target, from, message });

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
      'playwright-report',
      'test-results',
      'ios',
      'android',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: './tsconfig.json' })],
    },
    rules: {
      'import-x/no-restricted-paths': [
        'error',
        {
          basePath: import.meta.dirname,
          zones: [
            zone('./src/content', './src/engine', 'content must not import engine'),
            zone('./src/content', './src/persistence', 'content must not import persistence'),
            zone('./src/content', './src/ui', 'content must not import ui'),
            zone('./src/engine', './src/persistence', 'engine must not import persistence'),
            zone('./src/engine', './src/ui', 'engine must not import ui'),
            zone('./src/persistence', './src/ui', 'persistence must not import ui'),
          ],
        },
      ],
      'import-x/no-cycle': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@capacitor/*'],
              message: 'Import Capacitor only inside src/ui/platform/ and expose a web fallback.',
            },
          ],
        },
      ],
      'import-x/no-unresolved': 'off',
      'import-x/no-named-as-default': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // The engine and content packages are pure: no DOM, no browser globals.
    files: ['src/engine/**/*.ts', 'src/content/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'localStorage',
        'sessionStorage',
        'navigator',
        'requestAnimationFrame',
        'setTimeout',
        'setInterval',
        'fetch',
        'Audio',
      ],
    },
  },
  {
    // Plain JS tooling files are not part of the TS project.
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
    rules: { 'import-x/no-named-as-default-member': 'off' },
  },
  {
    files: ['src/ui/platform/**', 'capacitor.config.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'e2e/**', '*.config.{ts,js}', 'vitest.setup.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      'no-restricted-globals': 'off',
    },
  },
);
