import { DELETED_ACCOUNT_TEXT_REMOVED, type AuditMetadata } from '@fena-test-task/shared';

/** The audited fields that hold a person's own words or identity; the database trigger allows exactly these. */
export const PERSONAL_CHANGE_KEYS = ['name', 'email', 'suspensionReason'] as const;

/**
 * The metadata with the before and after of each personal field blanked (an absent value stays
 * absent, so the row still says that a reason was set), or `null` when there is nothing to blank.
 */
export function redactPersonalChanges(metadata: AuditMetadata): AuditMetadata | null {
  const changes = metadata.changes;
  if (!changes) return null;
  const redacted = { ...changes };
  let touched = false;
  for (const key of PERSONAL_CHANGE_KEYS) {
    const change = changes[key];
    if (!change) continue;
    const blank = (value: unknown) => (value === null ? null : DELETED_ACCOUNT_TEXT_REMOVED);
    redacted[key] = { from: blank(change.from), to: blank(change.to) };
    touched = true;
  }
  return touched ? { ...metadata, changes: redacted } : null;
}
