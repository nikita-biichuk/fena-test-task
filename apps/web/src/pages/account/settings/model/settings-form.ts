import type { AccountProfile, UpdateAccountRequest } from '@fena-test-task/shared';

export type SettingsDraft = Pick<AccountProfile, 'name' | 'deliveryCountry' | 'orderCurrency'>;

export const draftOf = (profile: AccountProfile): SettingsDraft => ({
  name: profile.name,
  deliveryCountry: profile.deliveryCountry,
  orderCurrency: profile.orderCurrency,
});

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
