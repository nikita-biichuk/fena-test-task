import { Injectable } from '@nestjs/common';
import {
  EMAIL_SAMPLE_VARIABLES,
  isEmailType,
  validateEmailTemplate,
  type AdminTemplate,
  type AdminTemplateListResponse,
  type AdminTemplateResponse,
  type EmailType,
  type TemplatePreviewRequest,
  type TemplatePreviewResponse,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { NotFoundError } from '../../../infrastructure/errors';
import { EmailTemplatesService, type EmailTemplate } from '../../notifications';

/** The admin's view of the email templates: the list, the live preview, the save and the reset. */
@Injectable()
export class AdminTemplatesService {
  constructor(private readonly templates: EmailTemplatesService) {}

  /** Every email type with its template, allowed variables and default wording. */
  async list(): Promise<AdminTemplateListResponse> {
    return { templates: (await this.templates.list()).map(toAdminTemplate) };
  }

  /** Renders the text being edited with sample data, and lists what is wrong with it. Saves nothing. */
  preview(type: string, body: TemplatePreviewRequest): TemplatePreviewResponse {
    const emailType = typeOf(type);
    const sample = EMAIL_SAMPLE_VARIABLES[emailType];
    return {
      ...this.templates.render(body, sample),
      issues: validateEmailTemplate(emailType, body),
      sample,
    };
  }

  /** Saves a template. The templates service checks the body with the shared schema of this email type. */
  async save(type: string, body: unknown, actor: AuditActor): Promise<AdminTemplateResponse> {
    return { template: toAdminTemplate(await this.templates.update(typeOf(type), body, actor)) };
  }

  /** Puts the default subject and body back. */
  async reset(type: string, actor: AuditActor): Promise<AdminTemplateResponse> {
    return { template: toAdminTemplate(await this.templates.reset(typeOf(type), actor)) };
  }
}

function typeOf(value: string): EmailType {
  if (!isEmailType(value)) throw new NotFoundError('Email type not found.');
  return value;
}

function toAdminTemplate(template: EmailTemplate): AdminTemplate {
  return {
    type: template.type,
    description: template.definition.description,
    subject: template.subject,
    bodyMarkdown: template.bodyMarkdown,
    defaultSubject: template.definition.defaultSubject,
    defaultBodyMarkdown: template.definition.defaultBodyMarkdown,
    variables: template.definition.variables.map(({ name, required, description }) => ({
      name,
      required,
      description,
    })),
    isCustomized: template.isCustomized,
    updatedAt: template.updatedAt?.toISOString() ?? null,
    updatedBy: template.updatedBy,
  };
}
