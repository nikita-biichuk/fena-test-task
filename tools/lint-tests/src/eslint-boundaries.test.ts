import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { fixturesDir, repoRoot } from './paths';

// Each fixture is a small file with two header lines:
//   // lint-as: <repo relative path the code pretends to live at>
//   // expect: pass | <rule id that must report an error>
// The fixture is linted with the repo's real ESLint config under its pretend path, so the
// import rules see it where a real file would be.
const eslintFixturesDir = join(fixturesDir, 'eslint');

interface Fixture {
  name: string;
  lintAs: string;
  expect: string;
  code: string;
}

function loadFixtures(): Fixture[] {
  return readdirSync(eslintFixturesDir)
    .filter((file) => file.endsWith('.fixture.ts'))
    .sort()
    .map((file) => {
      const code = readFileSync(join(eslintFixturesDir, file), 'utf8');
      const lintAs = /^\/\/ lint-as: (.+)$/m.exec(code)?.[1]?.trim();
      const expected = /^\/\/ expect: (.+)$/m.exec(code)?.[1]?.trim();
      if (!lintAs || !expected) throw new Error(`${file} is missing its lint-as or expect header`);
      return { name: file.replace('.fixture.ts', ''), lintAs, expect: expected, code };
    });
}

const eslint = new ESLint({ cwd: repoRoot });
const fixtures = loadFixtures();

describe('import rules, using the real ESLint config', () => {
  it('finds fixtures for every rule in the spec', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(15);
    expect(fixtures.some((f) => f.expect === 'pass')).toBe(true);
    expect(fixtures.some((f) => f.expect !== 'pass')).toBe(true);
  });

  it.each(fixtures)('$name', async (fixture) => {
    const [result] = await eslint.lintText(fixture.code, {
      filePath: resolve(repoRoot, fixture.lintAs),
    });
    expect(result).toBeDefined();
    const errors = (result?.messages ?? []).filter((m) => m.severity === 2);

    // Only the import rules are under test. Unrelated findings in a fixture are ignored.
    const importErrors = errors.filter(
      (m) => m.ruleId?.startsWith('boundaries/') || m.ruleId === 'no-restricted-imports',
    );
    const fatal = errors.filter((m) => m.ruleId === null);
    expect(fatal).toEqual([]);

    if (fixture.expect === 'pass') {
      expect(importErrors).toEqual([]);
    } else {
      expect(importErrors.map((m) => m.ruleId)).toContain(fixture.expect);
    }
  });

  it('does not pick up the fixtures in a normal lint run', async () => {
    for (const fixture of fixtures) {
      const file = join(eslintFixturesDir, `${fixture.name}.fixture.ts`);
      expect(await eslint.isPathIgnored(file)).toBe(true);
    }
    // A full lint of the fixtures folder reports nothing, because every file is ignored.
    const results = await eslint.lintFiles([eslintFixturesDir]).catch((error: Error) => error);
    if (Array.isArray(results)) expect(results).toEqual([]);
    else expect(results.message).toMatch(/ignored|All files matched/i);
  });
});
