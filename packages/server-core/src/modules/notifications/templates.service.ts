import { Injectable } from '@nestjs/common';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  emailTemplateSchemaFor,
  type AuditMetadata,
  type EmailTemplateDefinition,
  type EmailTemplateInput,
  type EmailType,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { TransactionRunner } from '../database';
import { ValidationError } from '../errors';
import { renderEmail, type RenderedEmail } from './domain/render-email';
import type { EmailTemplateRow } from './notifications.schema';
import { TemplatesRepository } from './templates.repository';

/** A template as admins and the renderer see it. */
export interface EmailTemplate {
  type: EmailType;
  subject: string;
  bodyMarkdown: string;
  /** The fixed list of variables and the default wording of this email type. */
  definition: EmailTemplateDefinition;
  /** True when the stored text differs from the seeded default. */
  isCustomized: boolean;
  updatedAt: Date | null;
  updatedBy: string | null;
}

/** Reads and edits email templates. The variable list of each type is fixed in `@fena/shared`. */
@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly repository: TemplatesRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** Every email type with its current template. */
  async list(): Promise<EmailTemplate[]> {
    const rows = new Map((await this.repository.findAll()).map((row) => [row.type, row]));
    return EMAIL_TYPES.map((type) => toTemplate(type, rows.get(type)));
  }

  /** The current template of one type. Falls back to the default if the seed has not run. */
  async get(type: EmailType): Promise<EmailTemplate> {
    const rows = await this.repository.findAll();
    return toTemplate(
      type,
      rows.find((row) => row.type === type),
    );
  }

  /**
   * Saves an edited template. Rejected when it uses a variable the type does not declare or
   * drops a required one. The change is audited with its before and after text.
   */
  async update(type: EmailType, input: unknown, actor: AuditActor): Promise<EmailTemplate> {
    const parsed = emailTemplateSchemaFor(type).safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
        })),
        `The ${type} template is invalid.`,
      );
    }
    return this.save(type, parsed.data, actor, 'notification.template_updated');
  }

  /** Puts the seeded default text back. */
  reset(type: EmailType, actor: AuditActor): Promise<EmailTemplate> {
    const { defaultSubject, defaultBodyMarkdown } = EMAIL_TEMPLATE_DEFINITIONS[type];
    return this.save(
      type,
      { subject: defaultSubject, bodyMarkdown: defaultBodyMarkdown },
      actor,
      'notification.template_reset',
    );
  }

  /** Renders template text with values, exactly as a real email would be. Used by previews. */
  render(template: EmailTemplateInput, variables: Record<string, string>): RenderedEmail {
    return renderEmail(template, variables);
  }

  private async save(
    type: EmailType,
    next: EmailTemplateInput,
    actor: AuditActor,
    action: 'notification.template_updated' | 'notification.template_reset',
  ): Promise<EmailTemplate> {
    await this.transactions.run(async () => {
      const existing = await this.repository.findByType(type);
      const before = existing ?? {
        subject: EMAIL_TEMPLATE_DEFINITIONS[type].defaultSubject,
        bodyMarkdown: EMAIL_TEMPLATE_DEFINITIONS[type].defaultBodyMarkdown,
      };
      await this.repository.upsert(type, next, actor.id ?? actor.type);
      const changes: NonNullable<AuditMetadata['changes']> = {};
      if (before.subject !== next.subject) {
        changes['subject'] = { from: before.subject, to: next.subject };
      }
      if (before.bodyMarkdown !== next.bodyMarkdown) {
        changes['bodyMarkdown'] = { from: before.bodyMarkdown, to: next.bodyMarkdown };
      }
      await this.audit.record({
        action,
        actor,
        target: { type: 'email_template', id: type },
        metadata: { changes },
      });
    });
    return this.get(type);
  }
}

function toTemplate(type: EmailType, row: EmailTemplateRow | undefined): EmailTemplate {
  const definition = EMAIL_TEMPLATE_DEFINITIONS[type];
  const subject = row?.subject ?? definition.defaultSubject;
  const bodyMarkdown = row?.bodyMarkdown ?? definition.defaultBodyMarkdown;
  return {
    type,
    subject,
    bodyMarkdown,
    definition,
    isCustomized:
      subject !== definition.defaultSubject || bodyMarkdown !== definition.defaultBodyMarkdown,
    updatedAt: row?.updatedAt ?? null,
    updatedBy: row?.updatedBy ?? null,
  };
}
