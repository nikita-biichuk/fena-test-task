import {
  SETTING_BOUNDS,
  settingSchemas,
  type AdminSettingsResponse,
  type SettingKey,
  type UpdateSettingsRequest,
} from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';

/** The editable fields of the settings page, each one number: a setting, or one country of the VAT rates. */
export const SETTING_FIELDS = [
  'orderExpiryMinutes',
  'vatRates.GB',
  'vatRates.IE',
  'refundWindowDays',
  'maxQuantityPerLine',
  'emailFailureRate',
] as const;

/** One editable field of the settings page. */
export type SettingField = (typeof SETTING_FIELDS)[number];

/** What is in the inputs: the text of each field. */
export type SettingsDraft = Record<SettingField, string>;

/** The draft that shows the stored settings. */
export function draftOf(settings: AdminSettingsResponse['settings']): SettingsDraft {
  return {
    orderExpiryMinutes: String(settings.orderExpiryMinutes),
    'vatRates.GB': String(settings.vatRates.GB),
    'vatRates.IE': String(settings.vatRates.IE),
    refundWindowDays: String(settings.refundWindowDays),
    maxQuantityPerLine: String(settings.maxQuantityPerLine),
    emailFailureRate: String(settings.emailFailureRate),
  };
}

/** The setting a field belongs to. */
export function settingOf(field: SettingField): SettingKey {
  return field.startsWith('vatRates') ? 'vatRates' : (field as SettingKey);
}

/** The bounds of a field, as the shared schemas define them. */
export function boundsOf(field: SettingField) {
  return SETTING_BOUNDS[field];
}

/** What a draft is turned into: the changes to send (only settings whose value differs), or an error for each bad field. */
export type DraftResult =
  | { ok: true; changes: UpdateSettingsRequest }
  | { ok: false; errors: Partial<Record<SettingField, string>> };

/**
 * Reads the inputs and checks every number against the same zod schemas the server uses. Returns the
 * settings that changed (a VAT rate sends both countries together, as the setting is one value), or
 * the message of each field that is wrong.
 */
export function readDraft(
  draft: SettingsDraft,
  stored: AdminSettingsResponse['settings'],
): DraftResult {
  const numbers: Partial<Record<SettingField, number>> = {};
  const errors: Partial<Record<SettingField, string>> = {};
  for (const field of SETTING_FIELDS) {
    const text = draft[field].trim();
    const value = text === '' ? Number.NaN : Number(text);
    if (Number.isNaN(value)) errors[field] = 'Enter a number.';
    else numbers[field] = value;
  }

  const candidate = {
    orderExpiryMinutes: numbers.orderExpiryMinutes,
    refundWindowDays: numbers.refundWindowDays,
    vatRates: { GB: numbers['vatRates.GB'], IE: numbers['vatRates.IE'] },
    maxQuantityPerLine: numbers.maxQuantityPerLine,
    emailFailureRate: numbers.emailFailureRate,
  };
  for (const key of Object.keys(settingSchemas) as SettingKey[]) {
    const parsed = settingSchemas[key].safeParse(candidate[key]);
    if (parsed.success) continue;
    // A nested issue (`vatRates` > `GB`) names its field by the dotted path.
    const issues = parsed.error.issues.map((issue) => ({
      path: [[key, ...issue.path.map(String)].join('.')],
      message: issue.message,
    }));
    for (const [path, message] of Object.entries(firstIssueByField({ issues }, SETTING_FIELDS))) {
      if (!(path in errors)) errors[path as SettingField] = message as string;
    }
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const changes: UpdateSettingsRequest = {};
  if (candidate.orderExpiryMinutes !== stored.orderExpiryMinutes) {
    changes.orderExpiryMinutes = candidate.orderExpiryMinutes as number;
  }
  if (candidate.refundWindowDays !== stored.refundWindowDays) {
    changes.refundWindowDays = candidate.refundWindowDays as number;
  }
  if (
    candidate.vatRates.GB !== stored.vatRates.GB ||
    candidate.vatRates.IE !== stored.vatRates.IE
  ) {
    changes.vatRates = { GB: candidate.vatRates.GB as number, IE: candidate.vatRates.IE as number };
  }
  if (candidate.maxQuantityPerLine !== stored.maxQuantityPerLine) {
    changes.maxQuantityPerLine = candidate.maxQuantityPerLine as number;
  }
  if (candidate.emailFailureRate !== stored.emailFailureRate) {
    changes.emailFailureRate = candidate.emailFailureRate as number;
  }
  return { ok: true, changes };
}
