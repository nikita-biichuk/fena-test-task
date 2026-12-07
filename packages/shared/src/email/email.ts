import { z } from 'zod';

/** Every kind of email the system sends. Each has an admin editable template. */
export const EMAIL_TYPES = [
  'test',
  'magic_link',
  'order_confirmation',
  'refund_completed',
  'refund_rejected',
  'account_suspended',
  'support_ticket_received',
] as const;

/** One email type. */
export type EmailType = (typeof EMAIL_TYPES)[number];

/** Error codes of the outbox's own refusals, which the failed emails screen tells apart. */
export const EMAIL_ERROR_CODES = ['EMAIL_RECIPIENT_DELETED'] as const;

/** One outbox error code. */
export type EmailErrorCode = (typeof EMAIL_ERROR_CODES)[number];

/** A `{{variable}}` a template of one email type may use. */
export interface EmailVariable {
  name: string;
  required: boolean;
  description: string;
  /** Holds a secret such as a login link; removed from the outbox row once the email is sent. */
  secret?: boolean;
}

/** Everything fixed about one email type: its variables and its default wording. */
export interface EmailTemplateDefinition {
  description: string;
  variables: readonly EmailVariable[];
  defaultSubject: string;
  defaultBodyMarkdown: string;
}

/** The variable list and default template of every email type. Admins can only change the text. */
export const EMAIL_TEMPLATE_DEFINITIONS: Record<EmailType, EmailTemplateDefinition> = {
  test: {
    description: 'Sent by the `email:test` command to check that email works.',
    variables: [{ name: 'name', required: true, description: 'Recipient name' }],
    defaultSubject: 'Test email from Fena Test Task',
    defaultBodyMarkdown:
      'Hello {{name}},\n\nThis is a **test email**. If you can read it, email delivery works.\n',
  },
  magic_link: {
    description: 'Login link for customers and admins.',
    variables: [
      { name: 'name', required: true, description: 'Recipient name' },
      { name: 'link', required: true, description: 'One time login link', secret: true },
      { name: 'expiresInMinutes', required: true, description: 'Minutes until the link expires' },
    ],
    defaultSubject: 'Your Fena Test Task login link',
    defaultBodyMarkdown:
      'Hello {{name}},\n\n[Log in to Fena Test Task]({{link}})\n\nThis link works once and expires in {{expiresInMinutes}} minutes. If you did not ask for it, you can ignore this email.\n',
  },
  order_confirmation: {
    description: 'Sent after a successful payment.',
    variables: [
      { name: 'name', required: true, description: 'Customer name' },
      { name: 'orderId', required: true, description: 'Order number' },
      {
        name: 'currency',
        required: false,
        description: 'Order currency code (amounts already include the sign)',
      },
      {
        name: 'lines',
        required: true,
        description: 'Order lines with their amounts, one per line of text',
      },
      { name: 'subtotal', required: false, description: 'Subtotal before discount, with currency' },
      { name: 'discount', required: false, description: 'Discount amount, with currency' },
      { name: 'vat', required: false, description: 'VAT amount, with currency' },
      { name: 'vatRatePercent', required: false, description: 'VAT rate, a number such as 20' },
      {
        name: 'deliveryCountry',
        required: false,
        description: 'Country the order is delivered to',
      },
      { name: 'total', required: true, description: 'Total paid, with currency' },
      {
        name: 'orderUrl',
        required: false,
        description: 'Link to the order page, which asks a guest to log in first',
      },
    ],
    defaultSubject: 'Your Fena Test Task order {{orderId}} is confirmed',
    defaultBodyMarkdown:
      'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}}\n- Discount: {{discount}}\n- VAT ({{vatRatePercent}}%, {{deliveryCountry}}): {{vat}}\n\nTotal paid: **{{total}}**\n\n[View your order]({{orderUrl}})\n\nLog in with the email address of this order to see it or to ask for a refund.\n',
  },
  refund_completed: {
    description: 'Sent when a refund has been completed.',
    variables: [
      { name: 'name', required: true, description: 'Customer name' },
      { name: 'orderId', required: true, description: 'Order number' },
      { name: 'amount', required: true, description: 'Refunded amount, with currency' },
    ],
    defaultSubject: 'Your refund for order {{orderId}}',
    defaultBodyMarkdown:
      'Hello {{name}},\n\nYour refund of **{{amount}}** for order {{orderId}} has been completed.\n',
  },
  refund_rejected: {
    description: 'Sent when a refund request is rejected.',
    variables: [
      { name: 'name', required: true, description: 'Customer name' },
      { name: 'orderId', required: true, description: 'Order number' },
      { name: 'reason', required: true, description: 'Why the request was rejected' },
    ],
    defaultSubject: 'Your refund request for order {{orderId}}',
    defaultBodyMarkdown:
      'Hello {{name}},\n\nWe could not approve your refund request for order {{orderId}}.\n\nReason: {{reason}}\n',
  },
  account_suspended: {
    description: 'Sent instead of a login link when someone asks for one for a suspended account.',
    variables: [
      { name: 'name', required: true, description: 'Customer name' },
      {
        name: 'supportEmail',
        required: false,
        description: 'The support address from the settings, filled in when the email is sent',
      },
    ],
    defaultSubject: 'Your Fena Test Task account is suspended',
    defaultBodyMarkdown:
      'Hello {{name}},\n\nSomeone asked for a login link for your Fena Test Task account, but the account is suspended, so we did not send one.\n\nPlease email {{supportEmail}} if you think this is a mistake.\n',
  },
  support_ticket_received: {
    description:
      'Sent to whoever sent a support message. It never repeats their text, only the ticket number.',
    variables: [
      { name: 'ticketNumber', required: true, description: 'Ticket number, such as T-3F2A9C1B' },
    ],
    defaultSubject: 'We got your message, ticket {{ticketNumber}}',
    defaultBodyMarkdown:
      'Hello,\n\nWe got your message and a person will answer by email. Your ticket number is **{{ticketNumber}}**.\n\nPlease keep the number and quote it if you write to us again.\n',
  },
};

/** Type guard for an email type received from outside. */
export function isEmailType(value: string): value is EmailType {
  return (EMAIL_TYPES as readonly string[]).includes(value);
}

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g;

/** Names of the `{{variables}}` a piece of template text uses, in order, without repeats. */
export function extractTemplateVariables(text: string): string[] {
  return [...new Set([...text.matchAll(VARIABLE_PATTERN)].map((match) => match[1] as string))];
}

/** Replaces `{{name}}` placeholders in one pass, by the same rule validation uses. */
export function replaceTemplateVariables(text: string, valueOf: (name: string) => string): string {
  return text.replace(VARIABLE_PATTERN, (_match, name: string) => valueOf(name));
}

/** One problem found in a template. */
export interface TemplateIssue {
  path: 'subject' | 'bodyMarkdown';
  message: string;
}

/** Checks a template against the declared variables of its email type. Empty means valid. */
export function validateEmailTemplate(
  type: EmailType,
  template: { subject: string; bodyMarkdown: string },
): TemplateIssue[] {
  const declared = EMAIL_TEMPLATE_DEFINITIONS[type].variables;
  const declaredNames = new Set(declared.map((variable) => variable.name));
  const issues: TemplateIssue[] = [];

  for (const path of ['subject', 'bodyMarkdown'] as const) {
    for (const name of extractTemplateVariables(template[path])) {
      if (!declaredNames.has(name)) {
        issues.push({ path, message: `Unknown variable {{${name}}} for ${type} emails.` });
      }
    }
  }

  const used = new Set([
    ...extractTemplateVariables(template.subject),
    ...extractTemplateVariables(template.bodyMarkdown),
  ]);
  for (const variable of declared) {
    if (variable.required && !used.has(variable.name)) {
      issues.push({
        path: 'bodyMarkdown',
        message: `Required variable {{${variable.name}}} is missing.`,
      });
    }
  }
  return issues;
}

/** Subject plus Markdown body: what an admin edits. */
export const emailTemplateInputSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((value) => !/[\r\n]/.test(value), 'The subject must be one line.'),
  bodyMarkdown: z.string().trim().min(1).max(20_000),
});

/** Type of the editable part of a template. */
export type EmailTemplateInput = z.infer<typeof emailTemplateInputSchema>;

/** Template input schema for one email type. */
export function emailTemplateSchemaFor(type: EmailType): z.ZodType<EmailTemplateInput> {
  return emailTemplateInputSchema.superRefine((template, context) => {
    for (const issue of validateEmailTemplate(type, template)) {
      context.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
  });
}

/** Sample values for the template preview, one per declared variable of each email type. */
export const EMAIL_SAMPLE_VARIABLES: Record<EmailType, Record<string, string>> = {
  test: { name: 'Ada Example' },
  magic_link: {
    name: 'Ada Example',
    link: 'https://shop.example.com/login/verify#token=sample',
    expiresInMinutes: '15',
  },
  order_confirmation: {
    name: 'Ada Example',
    orderId: '3F2A9C1B',
    currency: 'GBP',
    lines: '2 x Oak Coffee Table: £240.00 incl. VAT\n1 x Desk Lamp: £36.00 incl. VAT',
    subtotal: '£230.00',
    discount: '£23.00',
    vat: '£41.40',
    vatRatePercent: '20',
    deliveryCountry: 'United Kingdom',
    total: '£248.40',
    orderUrl: 'https://shop.example.com/orders/3f2a9c1b-0000-4000-8000-000000000000',
  },
  refund_completed: { name: 'Ada Example', orderId: '3F2A9C1B', amount: '£248.40' },
  refund_rejected: {
    name: 'Ada Example',
    orderId: '3F2A9C1B',
    reason: 'The item was used and returned too late.',
  },
  account_suspended: { name: 'Ada Example', supportEmail: 'support@fena-test-task.example' },
  support_ticket_received: { ticketNumber: 'T-3F2A9C1B' },
};

/** One template as the admin page shows it: the text, the default, and the fixed variables. */
export const adminTemplateSchema = z.object({
  type: z.enum(EMAIL_TYPES),
  description: z.string(),
  subject: z.string(),
  bodyMarkdown: z.string(),
  defaultSubject: z.string(),
  defaultBodyMarkdown: z.string(),
  variables: z.array(
    z.object({ name: z.string(), required: z.boolean(), description: z.string() }),
  ),
  /** True when the stored text differs from the default, so "reset to default" does something. */
  isCustomized: z.boolean(),
  updatedAt: z.iso.datetime().nullable(),
  updatedBy: z.string().nullable(),
});

/** Type of one template on the admin page. */
export type AdminTemplate = z.infer<typeof adminTemplateSchema>;

/** Answer of the template list. */
export const adminTemplateListResponseSchema = z.object({
  templates: z.array(adminTemplateSchema),
});

/** Type of the template list answer. */
export type AdminTemplateListResponse = z.infer<typeof adminTemplateListResponseSchema>;

/** Answer of a template save or reset. */
export const adminTemplateResponseSchema = z.object({ template: adminTemplateSchema });

/** Type of the template save or reset answer. */
export type AdminTemplateResponse = z.infer<typeof adminTemplateResponseSchema>;

/** Body of the live preview: the unsaved text being edited, lenient for half typed templates. */
export const templatePreviewRequestSchema = z.object({
  subject: z.string().max(200),
  bodyMarkdown: z.string().max(20_000),
});

/** Type of the preview body. */
export type TemplatePreviewRequest = z.infer<typeof templatePreviewRequestSchema>;

/** Answer of the live preview: the email with sample data, and what is wrong with the text. */
export const templatePreviewResponseSchema = z.object({
  subject: z.string(),
  /** Sanitised by the same renderer that builds real emails, so it is safe to show as HTML. */
  bodyHtml: z.string(),
  bodyText: z.string(),
  issues: z.array(z.object({ path: z.enum(['subject', 'bodyMarkdown']), message: z.string() })),
  sample: z.record(z.string(), z.string()),
});

/** Type of the preview answer. */
export type TemplatePreviewResponse = z.infer<typeof templatePreviewResponseSchema>;
