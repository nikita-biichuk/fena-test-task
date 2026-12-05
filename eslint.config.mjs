import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const rootPath = import.meta.dirname;

// Only the public entry of a workspace package may be imported by name.
const subpathImports = {
  group: ['@fena-test-task/server-core/*', '@fena-test-task/shared/*'],
  message: 'Import a workspace package through its public entry point only.',
};
const webTestHelpers = {
  group: ['**/test/**'],
  message: 'Application code never imports the test helpers in apps/web/test.',
};
const webForbidden = {
  group: ['@fena-test-task/server-core', '@fena-test-task/api', '@fena-test-task/worker'],
  message:
    'The web app must not depend on backend code. Share code through @fena-test-task/shared.',
};

// Colors come from theme tokens only (see apps/web/src/app/styles/index.css). The patterns run
// over string and template literals, so className, cn(...) and cva(...) are all covered.
// esquery regex literals cannot contain a slash, so `/` is written as \x2f.
const colorUtility =
  '(?:bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|shadow|decoration|accent|caret|divide|placeholder)';
const classStart = String.raw`(?:^|[\s:!])`;
const literalColorArbitrary = String.raw`${classStart}${colorUtility}-\[(?:color:)?(?:#|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\()`;
const paletteName =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe';
const paletteClass = String.raw`${classStart}${colorUtility}-(?:white|black|(?:${paletteName})-(?:50|[1-9]00|950))(?:\x2f[\w.%\[\]-]+)?(?=$|[\s!])`;
const colorMessage =
  'Use a theme token class (bg-primary, text-muted-foreground, border-border), not a literal or palette color. Change the palette in src/app/styles/index.css.';
const colorSelectors = (node, key) => [
  {
    selector: `${node}[${key}=/${literalColorArbitrary}/]`,
    message: colorMessage,
  },
  {
    selector: `${node}[${key}=/${paletteClass}/]`,
    message: colorMessage,
  },
];
const styleColorValue = String.raw`^\s*(?:#|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\()`;
const webColorRules = [
  ...colorSelectors('Literal', 'value'),
  ...colorSelectors('TemplateElement', 'value.raw'),
  {
    selector: `JSXAttribute[name.name='style'] Property[key.name=/color|^(?:fill|stroke|background)$/i] > Literal[value=/${styleColorValue}/i]`,
    message: colorMessage,
  },
];

// Every control is a shadcn component: no native dropdown and no native date picker.
const nativeDateMessage =
  'Use the shadcn DatePicker (Popover and Calendar), not a native date input.';
const nativeControlRules = [
  {
    selector: "JSXOpeningElement[name.name='select']",
    message: 'Use the shadcn Select (shared/ui/select, or OptionSelect), not a native <select>.',
  },
  {
    selector: "JSXAttribute[name.name='type'][value.value=/^(date|datetime-local|month|week)$/]",
    message: nativeDateMessage,
  },
  {
    selector:
      "JSXAttribute[name.name='type'] > JSXExpressionContainer > Literal[value=/^(date|datetime-local|month|week)$/]",
    message: nativeDateMessage,
  },
];

// Config is read from the environment once, in the config module, validated and injected.
const noProcessEnv = {
  selector: "MemberExpression[object.name='process'][property.name='env']",
  message:
    'Do not read process.env here. Inject AppConfig (packages/server-core/src/infrastructure/config) instead.',
};

const entryOf = (type, file) => ({ element: { type, fileInternalPath: file } });
const sharedEntry = entryOf('shared', 'src/index.ts');
const coreEntry = entryOf('server-core', 'src/index.ts');
const moduleEntry = entryOf('server-module', 'index.ts');
const infraEntry = entryOf('server-infra', 'index.ts');
const adminEntry = entryOf('server-admin', 'index.ts');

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
    // Long files hide how a unit is built: split by role before a file passes 250 lines.
    files: ['**/*.{ts,tsx,mjs}'],
    ignores: [
      '**/*.test.*',
      'packages/server-core/test/**',
      'packages/server-core/drizzle/**',
      'tools/e2e/tests/**',
      'apps/web/src/shared/ui/{alert,avatar,badge,button,card,checkbox,dialog,dropdown-menu,field,input,label,separator,skeleton,table,textarea}.tsx',
    ],
    rules: { 'max-lines': ['error', { max: 250, skipBlankLines: true, skipComments: true }] },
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
    files: ['apps/api/src/**/*.ts', 'apps/worker/src/**/*.ts', 'packages/server-core/src/**/*.ts'],
    // Unit tests set the environment on purpose (test/ is outside these globs), and the
    // config folder reads it.
    ignores: ['packages/server-core/src/infrastructure/config/**', '**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', noProcessEnv] },
  },
  {
    // Unit tests beside their file may use the shared test helpers; nothing else may.
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [subpathImports, webForbidden, webTestHelpers] },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...webColorRules, ...nativeControlRules] },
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
          type: 'server-infra',
          pattern: 'packages/server-core/src/infrastructure/*',
          partialMatch: false,
          capture: ['name'],
        },
        // The admin area is a module of its own kind: only the roots (and tests) import it.
        {
          type: 'server-admin',
          pattern: 'packages/server-core/src/modules/admin',
          partialMatch: false,
        },
        {
          type: 'server-module',
          pattern: 'packages/server-core/src/modules/*',
          partialMatch: false,
          capture: ['name'],
        },
        { type: 'server-test', pattern: 'packages/server-core/test', partialMatch: false },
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
              // A module, or the root of server-core, may use another module and any
              // infrastructure folder only through its index.ts, and may use shared.
              from: { element: { types: ['server-module', 'server-admin', 'server-core'] } },
              allow: { to: [moduleEntry, infraEntry, sharedEntry] },
            },
            {
              // Nothing imports modules/admin except the roots of server-core (the root modules
              // and the scripts) and the tests: no business module, no infrastructure.
              from: { element: { types: ['server-core', 'server-test'] } },
              allow: { to: [adminEntry] },
            },
            {
              // Tests and test helpers (packages/server-core/test) may use the roots, the
              // bootstrap and the scripts of src, and a module or infrastructure folder
              // through its index.ts. Nothing under src/ may import test/: no policy allows it.
              from: { element: { type: 'server-test' } },
              allow: {
                to: [{ element: { type: 'server-core' } }, moduleEntry, infraEntry, sharedEntry],
              },
            },
            {
              // Infrastructure never imports a business module. Its folders use each other
              // only through index.ts, and it may use shared.
              from: { element: { type: 'server-infra' } },
              allow: { to: [infraEntry, sharedEntry] },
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
);
