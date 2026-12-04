import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from './paths';

// D-4: compiled server-core and shared code runs from each backend app's dist, so Node resolves
// its imports from the app's node_modules. Every runtime dependency of those two packages must
// therefore be declared by both backend apps, or the app fails at runtime while every other
// check stays green.
type Dependencies = Record<string, string>;

const readDependencies = (dir: string): Dependencies => {
  const manifest = JSON.parse(readFileSync(join(repoRoot, dir, 'package.json'), 'utf8')) as {
    dependencies?: Dependencies;
  };
  return manifest.dependencies ?? {};
};

const providers = ['packages/server-core', 'packages/shared'];
const apps = ['apps/api', 'apps/worker'];

describe.each(apps)('%s runtime dependencies', (app) => {
  const declared = readDependencies(app);

  it.each(providers)('declares every dependency of %s', (provider) => {
    const missing = Object.entries(readDependencies(provider))
      .filter(([name, range]) => !name.startsWith('@fena-test-task/') && declared[name] !== range)
      .map(([name, range]) => `${name}@${range}`);
    expect(missing).toEqual([]);
  });
});
