// Copies every `.env.example` of the repo to `.env` beside it, unless that `.env` already exists.
// Never overwrites, never reads an existing `.env`. Run with `pnpm setup:env` (part of
// `pnpm bootstrap`).
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIPPED_DIRECTORIES = new Set(['node_modules', '.git']);

function* findExamples(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) yield* findExamples(join(directory, entry.name));
    } else if (entry.name === '.env.example') {
      yield join(directory, entry.name);
    }
  }
}

for (const example of findExamples(repoRoot)) {
  const target = join(dirname(example), '.env');
  const name = relative(repoRoot, target);
  if (existsSync(target)) {
    console.log(`skipped  ${name} (already exists)`);
  } else {
    copyFileSync(example, target);
    console.log(`created  ${name}`);
  }
}
