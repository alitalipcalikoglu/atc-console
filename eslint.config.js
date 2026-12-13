import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

/**
 * Lint for the whole console: server code (JS with JSDoc types), route handlers (TypeScript), the
 * Svelte components and the tests. `npm run lint` fails on any warning, so the tree stays at zero.
 * Every rule turned off below says why.
 */
export default ts.config(
  { ignores: ['build/', '.svelte-kit/', 'public/', 'node_modules/', 'data/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    rules: {
      // `_name` marks a parameter or binding that exists for its position only (a hook's signature, an `{#each}` index).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      // A `@ts-nocheck` is allowed when it says why (one test supplies a compile-time rune at runtime).
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-nocheck': 'allow-with-description' }],
    },
  },
  {
    // The console is served at the site root and never behind a base path, so hrefs and goto() targets are plain paths.
    files: ['**/*.svelte', '**/*.svelte.js', '**/*.svelte.ts', 'src/lib/client/navigation.js'],
    rules: { 'svelte/no-navigation-without-resolve': 'off' },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.js', '**/*.svelte.ts'],
    languageOptions: { parserOptions: { parser: ts.parser, extraFileExtensions: ['.svelte'] } },
    rules: {
      // A bare `value;` at the top of an `$effect` reads a dependency on purpose.
      '@typescript-eslint/no-unused-expressions': 'off',
      // URLSearchParams and Date are built as short-lived locals here, never kept as reactive state.
      'svelte/prefer-svelte-reactivity': 'off',
    },
  },
  {
    // PM2 loads its ecosystem file with require(), so it stays CommonJS.
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
