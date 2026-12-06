import {
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  SETTING_DEFAULTS,
  type AdminEmailListResponse,
  type AdminFailedEmail,
  type AdminSettingsResponse,
  type AdminTemplate,
  type EmailType,
  type TemplatePreviewResponse,
} from '@fena-test-task/shared';
import { ok, type FakeResponse } from './api';

const AT = '2026-12-04T10:00:00.000Z';

/** The admin settings answer for the given values, none of them changed by anyone yet. */
export const settingsOf = (settings = SETTING_DEFAULTS): AdminSettingsResponse => ({
  settings,
  entries: Object.keys(settings).map((key) => ({ key, updatedAt: null, updatedBy: null })),
});

/** A failed email row, order confirmation by default. */
export const failedEmail = (overrides: Partial<AdminFailedEmail> = {}): AdminFailedEmail => ({
  id: 'e1',
  type: 'order_confirmation',
  to: 'grace@example.com',
  attempts: 5,
  lastError: 'Simulated email failure (emailFailureRate)',
  customerId: null,
  target: { type: 'order', id: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333' },
  createdAt: AT,
  failedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
  ...overrides,
});
/** The failed emails answer for these rows, one page. */
export const emailPage = (emails: AdminFailedEmail[]): FakeResponse =>
  ok({ items: emails, nextCursor: null, prevCursor: null } satisfies AdminEmailListResponse);

/** The admin view of a template: the shipped wording unless overridden. */
export const templateOf = (
  type: EmailType,
  overrides: Partial<AdminTemplate> = {},
): AdminTemplate => {
  const definition = EMAIL_TEMPLATE_DEFINITIONS[type];
  return {
    type,
    description: definition.description,
    subject: definition.defaultSubject,
    bodyMarkdown: definition.defaultBodyMarkdown,
    defaultSubject: definition.defaultSubject,
    defaultBodyMarkdown: definition.defaultBodyMarkdown,
    variables: definition.variables.map(({ name, required, description }) => ({
      name,
      required,
      description,
    })),
    isCustomized: false,
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
};
/** The templates answer: every type at its default unless overridden. */
export const templatesRoute = (
  overrides: Partial<Record<EmailType, Partial<AdminTemplate>>> = {},
): FakeResponse => ok({ templates: EMAIL_TYPES.map((type) => templateOf(type, overrides[type])) });

/** The preview answer of a clean template. */
export const previewOf = (
  overrides: Partial<TemplatePreviewResponse> = {},
): TemplatePreviewResponse => ({
  subject: 'Test email from Fena Test Task',
  bodyHtml: '<p>Hello <strong>Ada Example</strong></p>',
  bodyText: 'Hello Ada Example',
  issues: [],
  sample: { name: 'Ada Example' },
  ...overrides,
});
