import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTION_CATEGORY,
  AUDIT_CATEGORIES,
  CUSTOMER_REFUND_STATUSES,
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  ORDER_PAYMENT_STATUSES,
  REFUND_STATUSES,
  SETTING_DEFAULTS,
  SETTING_KEYS,
  adminRefundListQuerySchema,
  auditMetadataSchema,
  customerRefundSchema,
  emailTemplateSchemaFor,
  isSafeRedirectPath,
  loginLinkRequestSchema,
  meResponseSchema,
  normalizeEmail,
  problemDetailsSchema,
  rejectRefundRequestSchema,
  replaceTemplateVariables,
  requestRefundBodySchema,
  publicConfigSchema,
  settingSchemas,
  simulateRefundRequestSchema,
  validateEmailTemplate,
} from './index';
import { extractTemplateVariables } from './email/email';

describe('settings contract', () => {
  it('has a default for every key and each default passes its own schema', () => {
    expect(Object.keys(SETTING_DEFAULTS).sort()).toEqual([...SETTING_KEYS].sort());
    for (const key of SETTING_KEYS) {
      expect(settingSchemas[key].safeParse(SETTING_DEFAULTS[key]).success).toBe(true);
    }
  });

  it('accepts a VAT rate of at most two decimals and refuses more, so it fits numeric(5,2)', () => {
    const vat = (rate: number) => settingSchemas.vatRates.safeParse({ GB: rate, IE: 23 }).success;
    expect(vat(12.5)).toBe(true);
    expect(vat(12.35)).toBe(true);
    expect(vat(0)).toBe(true);
    expect(vat(12.345)).toBe(false);
    expect(vat(20.001)).toBe(false);
  });

  it('matches the documented defaults', () => {
    expect(SETTING_DEFAULTS).toEqual({
      orderExpiryMinutes: 10,
      refundWindowDays: 30,
      vatRates: { GB: 20, IE: 23 },
      maxQuantityPerLine: 99,
      emailFailureRate: 0,
      supportEmail: 'support@fena-test-task.example',
    });
  });

  it('accepts a support address only as a plain email, trimmed', () => {
    const parse = (value: string) => settingSchemas.supportEmail.safeParse(value);
    expect(parse('  help@shop.example ')).toMatchObject({
      success: true,
      data: 'help@shop.example',
    });
    for (const bad of ['', 'support', 'a b@shop.example', 'a@shop.example\r\nBcc: b@x.example']) {
      expect(parse(bad).success).toBe(false);
    }
    expect(parse(`${'a'.repeat(250)}@x.example`).success).toBe(false);
  });

  it('names the support address and the time to pay as the only public settings', () => {
    expect(Object.keys(publicConfigSchema.shape)).toEqual(['supportEmail', 'orderExpiryMinutes']);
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

describe('auth contract', () => {
  it('accepts only paths inside this site as a redirect target', () => {
    for (const ok of ['/account', '/admin/orders?page=2', '/']) {
      expect(isSafeRedirectPath(ok)).toBe(true);
    }
    for (const bad of [
      '//evil.test',
      '/\\evil.test',
      'https://evil.test',
      'account',
      '/a\nb',
      '',
    ]) {
      expect(isSafeRedirectPath(bad)).toBe(false);
    }
  });

  it('trims and validates the email of a login link request and rejects an unsafe next', () => {
    expect(loginLinkRequestSchema.parse({ email: '  Ada@Example.com ' }).email).toBe(
      'Ada@Example.com',
    );
    expect(loginLinkRequestSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(
      loginLinkRequestSchema.safeParse({ email: 'a@example.com', next: '//evil.test' }).success,
    ).toBe(false);
  });

  it('tells a customer from an admin by their kind', () => {
    expect(
      meResponseSchema.parse({
        user: { kind: 'admin', id: 'a', name: 'A', email: 'a@example.com' },
      }).user?.kind,
    ).toBe('admin');
    expect(meResponseSchema.parse({ user: null }).user).toBeNull();
    expect(
      meResponseSchema.safeParse({
        user: { kind: 'customer', id: 'a', name: 'A', email: 'a@example.com' },
      }).success,
    ).toBe(false);
  });

  it('marks the login link of the magic link email as a secret', () => {
    const secret = EMAIL_TEMPLATE_DEFINITIONS.magic_link.variables.filter((v) => v.secret);
    expect(secret.map((v) => v.name)).toEqual(['link']);
  });
});

describe('refund contract', () => {
  it('lists the six statuses of the state machine and the order status refunded', () => {
    expect([...REFUND_STATUSES]).toEqual([
      'requested',
      'approved',
      'rejected',
      'processing',
      'refunded',
      'refund_failed',
    ]);
    expect(ORDER_PAYMENT_STATUSES).toContain('refunded');
  });

  it('never exposes a failed attempt to a customer', () => {
    expect([...CUSTOMER_REFUND_STATUSES]).not.toContain('refund_failed');
    expect(
      customerRefundSchema.safeParse({
        id: 'r',
        orderId: 'o',
        amountMinor: 100,
        currency: 'GBP',
        status: 'refund_failed',
        rejectionReason: null,
        requestedAt: '2026-12-04T10:00:00.000Z',
        updatedAt: '2026-12-04T10:00:00.000Z',
      }).success,
    ).toBe(false);
  });

  it('needs a reason to reject, and only the two simulated outcomes', () => {
    expect(rejectRefundRequestSchema.safeParse({}).success).toBe(false);
    expect(rejectRefundRequestSchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(rejectRefundRequestSchema.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
    expect(rejectRefundRequestSchema.parse({ reason: '  Worn out ' }).reason).toBe('Worn out');
    expect(simulateRefundRequestSchema.safeParse({ outcome: 'success' }).success).toBe(true);
    expect(simulateRefundRequestSchema.safeParse({ outcome: 'maybe' }).success).toBe(false);
  });

  it('takes an empty refund request body and nothing else (an amount cannot be sent)', () => {
    expect(requestRefundBodySchema.safeParse({}).success).toBe(true);
    expect(requestRefundBodySchema.safeParse({ amountMinor: 1 }).success).toBe(false);
  });

  it('gives the admin queue query its defaults and bounds', () => {
    expect(adminRefundListQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(
      adminRefundListQuerySchema.parse({ status: 'open', cursor: 'abc', limit: '50' }),
    ).toEqual({
      status: 'open',
      cursor: 'abc',
      limit: 50,
    });
    expect(adminRefundListQuerySchema.parse({ cursor: '' }).cursor).toBeUndefined();
    expect(adminRefundListQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(adminRefundListQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(adminRefundListQuerySchema.safeParse({ status: 'nope' }).success).toBe(false);
  });

  it('types every refund audit action under the refund category', () => {
    for (const action of [
      'requested',
      'approved',
      'rejected',
      'processing',
      'completed',
      'failed',
    ]) {
      expect(AUDIT_ACTION_CATEGORY[`refund.${action}` as keyof typeof AUDIT_ACTION_CATEGORY]).toBe(
        'refund',
      );
    }
    expect(AUDIT_ACTION_CATEGORY['order.refunded']).toBe('order');
  });
});
