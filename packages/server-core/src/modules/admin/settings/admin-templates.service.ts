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

@Injectable()
export class AdminTemplatesService {
  constructor(private readonly templates: EmailTemplatesService) {}

  async list(): Promise<AdminTemplateListResponse> {
    return { templates: (await this.templates.list()).map(toAdminTemplate) };
  }

  preview(type: string, body: TemplatePreviewRequest): TemplatePreviewResponse {
    const emailType = typeOf(type);
    const sample = EMAIL_SAMPLE_VARIABLES[emailType];
    return {
      ...this.templates.render(body, sample),
      issues: validateEmailTemplate(emailType, body),
      sample,
    };
  }

  /** The templates service checks the body with the shared schema of this email type. */
  async save(type: string, body: unknown, actor: AuditActor): Promise<AdminTemplateResponse> {
    return { template: toAdminTemplate(await this.templates.update(typeOf(type), body, actor)) };
  }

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
