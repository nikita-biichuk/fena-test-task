// Builds and runs a backend app (apps/api or apps/worker) with SWC.
//
// Internal packages are consumed as TypeScript source with no build step of their own.
// Each app compiles its own sources plus packages/server-core and packages/shared into
// its own CommonJS output, mirroring the repo layout under <app>/dist, so plain `node`
// can run <app>/dist/apps/<name>/src/main.js.
//
// Usage (from an app directory):
//   node ../../scripts/backend.mjs build   one off build
//   node ../../scripts/backend.mjs dev     build, watch all sources, restart node on change
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformFile } from '@swc/core';
import { swcJsc } from './swc-options.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = process.cwd();
const distDir = join(appDir, 'dist');
const RECOMPILE_DEBOUNCE_MS = 50;
const workspacePackages = {
  '@fena-test-task/server-core': 'packages/server-core',
  '@fena-test-task/shared': 'packages/shared',
};
const sourceRoots = [
  join(appDir, 'src'),
  ...Object.values(workspacePackages).map((dir) => join(repoRoot, dir, 'src')),
];
const entry = join(distDir, relative(repoRoot, appDir), 'src', 'main.js');

// Tests and command line scripts (src/cli) never ship in an app. Test helpers and
// integration tests live in packages/server-core/test, outside every source root.
const isSource = (file) =>
  /\.ts$/.test(file) &&
  !/\.d\.ts$/.test(file) &&
  !/\.(test|spec)\.ts$/.test(file) &&
  !/[\\/]server-core[\\/]src[\\/]cli[\\/]/.test(file);
const outputPath = (file) => join(distDir, relative(repoRoot, file)).replace(/\.ts$/, '.js');

const swcOptions = (filename) => ({
  filename,
  swcrc: false,
  configFile: false,
  sourceMaps: true,
  module: { type: 'commonjs' },
  jsc: {
    ...swcJsc,
    baseUrl: repoRoot,
    paths: Object.fromEntries(
      Object.entries(workspacePackages).map(([name, dir]) => [name, [`${dir}/src/index.ts`]]),
    ),
  },
});

async function listSources(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .filter(isSource);
}

async function compile(file) {
  const out = outputPath(file);
  const { code, map } = await transformFile(file, swcOptions(file));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${code}\n//# sourceMappingURL=${out.split(sep).pop()}.map\n`);
  if (map) await writeFile(`${out}.map`, map);
}

// The app checks at startup that every migration of this folder is applied, so it ships beside
// the compiled code at the same relative path as in the source tree.
const migrationsSource = join(repoRoot, 'packages/server-core/drizzle');
const migrationsOut = join(distDir, 'packages/server-core/drizzle');

async function copyMigrations() {
  await rm(migrationsOut, { recursive: true, force: true });
  await cp(migrationsSource, migrationsOut, { recursive: true });
}

async function build() {
  await rm(distDir, { recursive: true, force: true });
  const files = (await Promise.all(sourceRoots.map(listSources))).flat();
  await Promise.all(files.map(compile));
  await copyMigrations();
  console.log(`[build] compiled ${files.length} files to ${relative(repoRoot, distDir)}`);
}

async function recompile(file) {
  try {
    await compile(file);
  } catch (error) {
    // A deleted file or a syntax error should not kill the watcher.
    if (error?.code === 'ENOENT') {
      const out = outputPath(file);
      await rm(out, { force: true });
      await rm(`${out}.map`, { force: true });
    } else {
      console.error(`[build] ${relative(repoRoot, file)}: ${error.message}`);
    }
  }
}

function watchSources() {
  const timers = new Map();
  // A migration generated while `pnpm dev` runs reaches the check without a manual rebuild.
  watch(migrationsSource, { recursive: true }, () => {
    clearTimeout(timers.get('migrations'));
    timers.set(
      'migrations',
      setTimeout(() => void copyMigrations(), RECOMPILE_DEBOUNCE_MS),
    );
  });
  for (const root of sourceRoots) {
    watch(root, { recursive: true }, (_event, name) => {
      if (!name) return;
      const file = join(root, name);
      if (!isSource(file)) return;
      clearTimeout(timers.get(file));
      timers.set(
        file,
        setTimeout(() => recompile(file), RECOMPILE_DEBOUNCE_MS),
      );
    });
  }
}

const mode = process.argv[2];

if (mode === 'build') {
  await build();
} else if (mode === 'dev') {
  await build();
  watchSources();
  const child = spawn(
    process.execPath,
    [
      '--watch',
      '--watch-preserve-output',
      `--env-file-if-exists=${join(appDir, '.env')}`,
      `--watch-path=${distDir}`,
      '--enable-source-maps',
      entry,
    ],
    { stdio: 'inherit' },
  );
  const stop = (signal) => {
    child.kill(signal);
    process.exit(0);
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  console.error('Usage: backend.mjs build|dev');
  process.exit(1);
}
