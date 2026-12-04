import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTION_CATEGORY,
  AUDIT_CATEGORIES,
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  SETTING_DEFAULTS,
  SETTING_KEYS,
  auditMetadataSchema,
  emailTemplateSchemaFor,
  extractTemplateVariables,
  normalizeEmail,
  problemDetailsSchema,
  replaceTemplateVariables,
  settingSchemas,
  validateEmailTemplate,
} from './index';

describe('settings contract', () => {
  it('has a default for every key and each default passes its own schema', () => {
    expect(Object.keys(SETTING_DEFAULTS).sort()).toEqual([...SETTING_KEYS].sort());
    for (const key of SETTING_KEYS) {
      expect(settingSchemas[key].safeParse(SETTING_DEFAULTS[key]).success).toBe(true);
    }
  });

  it('matches the documented defaults', () => {
    expect(SETTING_DEFAULTS).toEqual({
      orderExpiryMinutes: 10,
      refundWindowDays: 30,
      vatRates: { GB: 20, IE: 23 },
      maxQuantityPerLine: 99,
      emailFailureRate: 0,
    });
  });
});

describe('email template contract', () => {
  it('declares variables and a valid default template for every email type', () => {
    for (const type of EMAIL_TYPES) {
      const definition = EMAIL_TEMPLATE_DEFINITIONS[type];
      expect(definition.variables.length).toBeGreaterThan(0);
      expect(
        validateEmailTemplate(type, {
          subject: definition.defaultSubject,
          bodyMarkdown: definition.defaultBodyMarkdown,
        }),
      ).toEqual([]);
      expect(
        emailTemplateSchemaFor(type).safeParse({
          subject: definition.defaultSubject,
          bodyMarkdown: definition.defaultBodyMarkdown,
        }).success,
      ).toBe(true);
    }
  });

  it('finds variables with or without spaces, once each', () => {
    expect(extractTemplateVariables('{{a}} {{ b }} {{a}} {{9x}} { {c} }')).toEqual(['a', 'b']);
  });

  it('normalizes an email the way it is stored', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
  });

  it('replaces the same placeholders it finds, in one pass', () => {
    expect(replaceTemplateVariables('{{a}} {{ b }} {{9x}}', (name) => `<${name}>`)).toBe(
      '<a> <b> {{9x}}',
    );
    expect(replaceTemplateVariables('{{a}}', () => '{{b}}')).toBe('{{b}}');
  });

  it('flags an undeclared variable and a dropped required one', () => {
    const issues = validateEmailTemplate('test', { subject: 'Hi', bodyMarkdown: 'Hello {{who}}' });
    expect(issues).toEqual([
      { path: 'bodyMarkdown', message: 'Unknown variable {{who}} for test emails.' },
      { path: 'bodyMarkdown', message: 'Required variable {{name}} is missing.' },
    ]);
  });

  it('turns issues into zod issues with the field path', () => {
    const result = emailTemplateSchemaFor('test').safeParse({
      subject: 'Hi',
      bodyMarkdown: 'No variable',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['bodyMarkdown']]);
  });
});

describe('audit contract', () => {
  it('maps every action to a known category', () => {
    for (const category of Object.values(AUDIT_ACTION_CATEGORY)) {
      expect(AUDIT_CATEGORIES).toContain(category);
    }
  });

  it('keeps extra metadata keys and checks the documented ones', () => {
    expect(auditMetadataSchema.parse({ custom: 1, attempt: 2 })).toEqual({ custom: 1, attempt: 2 });
    expect(auditMetadataSchema.safeParse({ attempt: 'two' }).success).toBe(false);
  });
});

describe('problem details contract', () => {
  it('accepts the documented shape and rejects a missing code', () => {
    const problem = {
      type: 'urn:x',
      title: 'Not Found',
      status: 404,
      detail: 'No.',
      code: 'NOT_FOUND',
    };
    expect(problemDetailsSchema.safeParse(problem).success).toBe(true);
    expect(problemDetailsSchema.safeParse({ ...problem, code: undefined }).success).toBe(false);
  });
});
