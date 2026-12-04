import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const rootPath = import.meta.dirname;

// Only the public entry of a workspace package may be imported by name.
const subpathImports = {
  group: ['@fena/server-core/*', '@fena/shared/*'],
  message: 'Import a workspace package through its public entry point only.',
};
const webForbidden = {
  group: ['@fena/server-core', '@fena/api', '@fena/worker'],
  message: 'The web app must not depend on backend code. Share code through @fena/shared.',
};

const entryOf = (type, file) => ({ element: { type, fileInternalPath: file } });
const sharedEntry = entryOf('shared', 'src/index.ts');
const coreEntry = entryOf('server-core', 'src/index.ts');

export default tseslint.config(
  {
    // Fixtures that deliberately break lint rules must never be linted as normal files.
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      'tools/lint-tests/fixtures/**',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      // Nest injects by emitted constructor metadata. A type only import of a class would drop it.
      '@typescript-eslint/consistent-type-imports': 'off',
      'no-restricted-imports': ['error', { patterns: [subpathImports] }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.flat['recommended-latest'].rules,
      'no-restricted-imports': ['error', { patterns: [subpathImports, webForbidden] }],
    },
  },
  {
    // Import boundaries. Violations are errors, never warnings.
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': rootPath,
      'import/resolver': {
        typescript: {
          noWarnOnMultipleProjects: true,
          project: [
            'apps/*/tsconfig.json',
            'packages/*/tsconfig.json',
            'packages/*/tsconfig.test.json',
          ],
        },
      },
      // Most specific first. Patterns match folders from the repo root.
      'boundaries/elements': [
        {
          type: 'server-module',
          pattern: 'packages/server-core/src/modules/*',
          partialMatch: false,
          capture: ['name'],
        },
        { type: 'server-core', pattern: 'packages/server-core', partialMatch: false },
        { type: 'shared', pattern: 'packages/shared', partialMatch: false },
        { type: 'app-api', pattern: 'apps/api', partialMatch: false },
        { type: 'app-worker', pattern: 'apps/worker', partialMatch: false },
        { type: 'app-web', pattern: 'apps/web', partialMatch: false },
      ],
    },
    rules: {
      // A relative import that lands in a folder matching no element is an error too,
      // so a new package or tool folder cannot be imported before it gets an element.
      'boundaries/no-unknown-dependencies': 'error',
      'boundaries/dependencies': [
        'error',
        {
          // Anything not allowed below is a violation.
          default: 'disallow',
          policies: [
            {
              // A module may use another module only through its index.ts, and may use shared.
              from: { element: { type: 'server-module' } },
              allow: {
                to: [entryOf('server-module', 'index.ts'), sharedEntry],
              },
            },
            {
              // Root modules and the public entry of server-core.
              from: { element: { type: 'server-core' } },
              allow: {
                to: [entryOf('server-module', 'index.ts'), sharedEntry],
              },
            },
            {
              // Backend apps are thin shells: server-core public entry and shared only.
              from: { element: { types: ['app-api', 'app-worker'] } },
              allow: { to: [coreEntry, sharedEntry] },
            },
            {
              // The web app may use shared only. No backend code.
              from: { element: { type: 'app-web' } },
              allow: { to: sharedEntry },
            },
            // packages/shared depends on nothing else in the repo, so it gets no allow policy.
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
);
