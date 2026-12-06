import type { AccountProfile, UpdateAccountRequest } from '@fena-test-task/shared';

export type SettingsDraft = Pick<AccountProfile, 'name' | 'deliveryCountry' | 'orderCurrency'>;

const draftOf = (profile: AccountProfile): SettingsDraft => ({
  name: profile.name,
  deliveryCountry: profile.deliveryCountry,
  orderCurrency: profile.orderCurrency,
});

/**
 * The draft is the saved profile plus what the customer touched, so a profile that changes under
 * the form (the header currency switch, another tab) shows in every field they did not edit.
 */
export const draftWith = (
  profile: AccountProfile,
  edits: Partial<SettingsDraft>,
): SettingsDraft => ({
  ...draftOf(profile),
  ...edits,
});

/** An edit that puts a field back to its saved value is dropped, so it follows the profile again. */
export function mergeEdits(
  edits: Partial<SettingsDraft>,
  next: Partial<SettingsDraft>,
  profile: AccountProfile,
): Partial<SettingsDraft> {
  const merged = { ...edits, ...next };
  const saved = draftOf(profile);
  const kept: Partial<SettingsDraft> = {};
  if (merged.name !== undefined && merged.name !== saved.name) kept.name = merged.name;
  if (merged.deliveryCountry !== undefined && merged.deliveryCountry !== saved.deliveryCountry) {
    kept.deliveryCountry = merged.deliveryCountry;
  }
  if (merged.orderCurrency !== undefined && merged.orderCurrency !== saved.orderCurrency) {
    kept.orderCurrency = merged.orderCurrency;
  }
  return kept;
}

/** Only what differs from what is saved, so Save stays off until something changed. */
export function changesOf(draft: SettingsDraft, saved: AccountProfile): UpdateAccountRequest {
  const changes: UpdateAccountRequest = {};
  if (draft.name.trim() !== saved.name) changes.name = draft.name;
  if (draft.deliveryCountry !== saved.deliveryCountry) {
    changes.deliveryCountry = draft.deliveryCountry;
  }
  if (draft.orderCurrency !== saved.orderCurrency) changes.orderCurrency = draft.orderCurrency;
  return changes;
}

/** A blank name is refused before the request; the server holds the rest of the rules. */
export function nameIssueOf(draft: SettingsDraft): string | null {
  return draft.name.trim() ? null : 'Enter your name.';
}
