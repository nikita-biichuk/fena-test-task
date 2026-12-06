import { Injectable } from '@nestjs/common';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  emailTemplateSchemaFor,
  type EmailTemplateDefinition,
  type EmailTemplateInput,
  type EmailType,
} from '@fena-test-task/shared';
import { AuditService, changesBetween, type AuditActor } from '../../audit';
import { TransactionRunner } from '../../../infrastructure/database';
import { ValidationError, zodFieldErrors } from '../../../infrastructure/errors';
import { renderEmail, type RenderedEmail } from '../domain/render-email';
import type { EmailTemplateRow } from '../notifications.schema';
import { TemplatesRepository } from './templates.repository';

export interface EmailTemplate {
  type: EmailType;
  subject: string;
  bodyMarkdown: string;
  definition: EmailTemplateDefinition;
  isCustomized: boolean;
  updatedAt: Date | null;
  updatedBy: string | null;
}

/** The variable list of each type is fixed in `@fena-test-task/shared`. */
@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly repository: TemplatesRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async list(): Promise<EmailTemplate[]> {
    const rows = new Map((await this.repository.findAll()).map((row) => [row.type, row]));
    return EMAIL_TYPES.map((type) => toTemplate(type, rows.get(type)));
  }

  /** Falls back to the default if the seed has not run. */
  async get(type: EmailType): Promise<EmailTemplate> {
    const rows = await this.repository.findAll();
    return toTemplate(
      type,
      rows.find((row) => row.type === type),
    );
  }

  /** Rejected when it uses a variable the type does not declare or drops a required one. */
  async update(type: EmailType, input: unknown, actor: AuditActor): Promise<EmailTemplate> {
    const parsed = emailTemplateSchemaFor(type).safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(zodFieldErrors(parsed.error), `The ${type} template is invalid.`);
    }
    return this.save(type, parsed.data, actor, 'notification.template_updated');
  }

  reset(type: EmailType, actor: AuditActor): Promise<EmailTemplate> {
    const { defaultSubject, defaultBodyMarkdown } = EMAIL_TEMPLATE_DEFINITIONS[type];
    return this.save(
      type,
      { subject: defaultSubject, bodyMarkdown: defaultBodyMarkdown },
      actor,
      'notification.template_reset',
    );
  }

  /** Used by the admin preview; the delivery job calls the same `renderEmail`, so the preview is the sent email. */
  render(
    template: EmailTemplateInput,
    variables: Record<string, string>,
    supportEmail: string,
  ): RenderedEmail {
    return renderEmail(template, variables, supportEmail);
  }

  private async save(
    type: EmailType,
    next: EmailTemplateInput,
    actor: AuditActor,
    action: 'notification.template_updated' | 'notification.template_reset',
  ): Promise<EmailTemplate> {
    await this.transactions.run(async () => {
      const existing = await this.repository.findForUpdate(type);
      const before = existing ?? {
        subject: EMAIL_TEMPLATE_DEFINITIONS[type].defaultSubject,
        bodyMarkdown: EMAIL_TEMPLATE_DEFINITIONS[type].defaultBodyMarkdown,
      };
      await this.repository.upsert(type, next, actor.id ?? actor.type);
      const changes = changesBetween(before, next, ['subject', 'bodyMarkdown']);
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
