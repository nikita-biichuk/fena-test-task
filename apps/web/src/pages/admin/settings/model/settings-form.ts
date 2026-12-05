import {
  SETTING_BOUNDS,
  settingSchemas,
  type AdminSettingsResponse,
  type SettingKey,
  type UpdateSettingsRequest,
} from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';

export const SETTING_FIELDS = [
  'orderExpiryMinutes',
  'vatRates.GB',
  'vatRates.IE',
  'refundWindowDays',
  'maxQuantityPerLine',
  'emailFailureRate',
] as const;

export type SettingField = (typeof SETTING_FIELDS)[number];

export type SettingsDraft = Record<SettingField, string>;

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

export function settingOf(field: SettingField): SettingKey {
  return field.startsWith('vatRates') ? 'vatRates' : (field as SettingKey);
}

export function boundsOf(field: SettingField) {
  return SETTING_BOUNDS[field];
}

type FieldErrors = Partial<Record<SettingField, string>>;

type DraftResult =
  { ok: true; changes: UpdateSettingsRequest } | { ok: false; errors: FieldErrors };

function parseNumbers(draft: SettingsDraft) {
  const numbers: Partial<Record<SettingField, number>> = {};
  const errors: FieldErrors = {};
  for (const field of SETTING_FIELDS) {
    const text = draft[field].trim();
    const value = text === '' ? Number.NaN : Number(text);
    if (Number.isNaN(value)) errors[field] = 'Enter a number.';
    else numbers[field] = value;
  }
  return { numbers, errors };
}

function candidateOf(numbers: Partial<Record<SettingField, number>>) {
  return {
    orderExpiryMinutes: numbers.orderExpiryMinutes,
    refundWindowDays: numbers.refundWindowDays,
    vatRates: { GB: numbers['vatRates.GB'], IE: numbers['vatRates.IE'] },
    maxQuantityPerLine: numbers.maxQuantityPerLine,
    emailFailureRate: numbers.emailFailureRate,
  };
}

type Candidate = ReturnType<typeof candidateOf>;

function addSchemaErrors(candidate: Candidate, errors: FieldErrors): void {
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
}

const SCALAR_SETTINGS = [
  'orderExpiryMinutes',
  'refundWindowDays',
  'maxQuantityPerLine',
  'emailFailureRate',
] as const;

function changesOf(
  candidate: Candidate,
  stored: AdminSettingsResponse['settings'],
): UpdateSettingsRequest {
  const changes: UpdateSettingsRequest = {};
  for (const key of SCALAR_SETTINGS) {
    if (candidate[key] !== stored[key]) changes[key] = candidate[key] as number;
  }
  // A VAT rate sends both countries together, as the setting is one value.
  if (
    candidate.vatRates.GB !== stored.vatRates.GB ||
    candidate.vatRates.IE !== stored.vatRates.IE
  ) {
    changes.vatRates = { GB: candidate.vatRates.GB as number, IE: candidate.vatRates.IE as number };
  }
  return changes;
}

/** Parses and validates the draft into the changes to send, or an error for each bad field. */
export function readDraft(
  draft: SettingsDraft,
  stored: AdminSettingsResponse['settings'],
): DraftResult {
  const { numbers, errors } = parseNumbers(draft);
  const candidate = candidateOf(numbers);
  addSchemaErrors(candidate, errors);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, changes: changesOf(candidate, stored) };
}
