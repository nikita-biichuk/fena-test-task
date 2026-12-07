import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_FOLDER, pendingMigrations, readJournal } from './migration-journal';

const journal = [
  { tag: '0000_init', when: 100 },
  { tag: '0001_next', when: 200 },
  { tag: '0002_last', when: 300 },
];

describe('pendingMigrations', () => {
  it('is empty when every journal entry is applied', () => {
    expect(pendingMigrations(journal, [100, 200, 300])).toEqual([]);
  });

  it('names the migrations that are missing, in journal order', () => {
    expect(pendingMigrations(journal, [100])).toEqual(['0001_next', '0002_last']);
    expect(pendingMigrations(journal, [])).toEqual(['0000_init', '0001_next', '0002_last']);
  });

  it('also finds a gap in the middle, which drizzle itself would never apply later', () => {
    expect(pendingMigrations(journal, [100, 300])).toEqual(['0001_next']);
  });
});

describe('readJournal', () => {
  it('lists every migration file the folder ships, in order', () => {
    const files = readdirSync(DEFAULT_MIGRATIONS_FOLDER)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => name.replace(/\.sql$/, ''))
      .sort();
    const tags = readJournal().map((entry) => entry.tag);
    expect(tags).toEqual(files);
    expect(readJournal().map((entry) => entry.when)).toEqual(
      [...readJournal().map((entry) => entry.when)].sort((a, b) => a - b),
    );
  });
});
