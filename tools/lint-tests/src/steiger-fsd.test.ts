import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { fixturesDir, repoRoot } from './paths';

const run = promisify(execFile);
const steigerBin = join(repoRoot, 'tools/lint-tests/node_modules/.bin/steiger');
const realConfig = join(repoRoot, 'apps/web/steiger.config.ts');

interface Diagnostic {
  ruleName: string;
  severity: string;
  message: string;
}

// Runs Steiger with the app's real config against a small FSD tree under fixtures/fsd.
async function steiger(fixture: string): Promise<{ code: number; diagnostics: Diagnostic[] }> {
  const cwd = join(fixturesDir, 'fsd', fixture);
  try {
    const { stdout } = await run(
      steigerBin,
      ['./src', '--config', realConfig, '--fail-on-warnings', '--reporter', 'json'],
      { cwd },
    );
    return { code: 0, diagnostics: JSON.parse(stdout) as Diagnostic[] };
  } catch (error) {
    const failure = error as { code?: number; stdout?: string };
    return {
      code: failure.code ?? 1,
      diagnostics: JSON.parse(failure.stdout ?? '[]') as Diagnostic[],
    };
  }
}

describe('FSD rules, using the real Steiger config', () => {
  it('accepts a correctly layered tree', async () => {
    const { code, diagnostics } = await steiger('clean');
    expect(diagnostics).toEqual([]);
    expect(code).toBe(0);
  });

  it('fails when a lower layer imports a higher one', async () => {
    const { code, diagnostics } = await steiger('lower-imports-higher');
    expect(code).not.toBe(0);
    expect(diagnostics).toEqual([
      expect.objectContaining({
        ruleName: 'fsd/forbidden-imports',
        severity: 'error',
        message: expect.stringContaining('higher layer'),
      }),
    ]);
  });

  it('fails when a slice imports another slice on the same layer', async () => {
    const { code, diagnostics } = await steiger('cross-slice-import');
    expect(code).not.toBe(0);
    expect(diagnostics).toEqual([
      expect.objectContaining({
        ruleName: 'fsd/forbidden-imports',
        severity: 'error',
        message: expect.stringContaining('cross-import'),
      }),
    ]);
  });

  it('accepts slice groups (a group folder without an index.ts)', async () => {
    const { code, diagnostics } = await steiger('grouped-clean');
    expect(diagnostics).toEqual([]);
    expect(code).toBe(0);
  });

  it('fails when two slices in the same group import each other', async () => {
    const { code, diagnostics } = await steiger('grouped-cross-import');
    expect(code).not.toBe(0);
    expect(diagnostics).toEqual([
      expect.objectContaining({
        ruleName: 'fsd/forbidden-imports',
        severity: 'error',
        message: expect.stringContaining('cross-import'),
      }),
    ]);
  });
});
