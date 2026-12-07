import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** One migration of the drizzle journal: its file tag and the timestamp drizzle stores when applied. */
export interface JournalEntry {
  tag: string;
  when: number;
}

/** The migrations folder shipped beside the code: the same relative path in `src` and in an app's `dist`. */
export const DEFAULT_MIGRATIONS_FOLDER = resolve(__dirname, '../../../drizzle');

export function readJournal(folder: string = DEFAULT_MIGRATIONS_FOLDER): JournalEntry[] {
  const raw = JSON.parse(readFileSync(resolve(folder, 'meta/_journal.json'), 'utf8')) as {
    entries: JournalEntry[];
  };
  return raw.entries.map(({ tag, when }) => ({ tag, when }));
}

/** Journal entries whose timestamp is not among the applied ones, in journal order. */
export function pendingMigrations(
  journal: readonly JournalEntry[],
  appliedCreatedAt: readonly number[],
): string[] {
  const applied = new Set(appliedCreatedAt);
  return journal.filter((entry) => !applied.has(entry.when)).map((entry) => entry.tag);
}
