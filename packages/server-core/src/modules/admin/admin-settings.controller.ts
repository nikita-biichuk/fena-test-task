import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  EMAIL_SAMPLE_VARIABLES,
  isEmailType,
  templatePreviewRequestSchema,
  updateSettingsRequestSchema,
  validateEmailTemplate,
  type AdminSettingsResponse,
  type AdminTemplate,
  type AdminTemplateListResponse,
  type AdminTemplateResponse,
  type TemplatePreviewResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, type Principal } from '../auth';
import { NotFoundError } from '../errors';
import { EmailTemplatesService, type EmailTemplate } from '../notifications';
import { SettingsService } from '../settings';

class UpdateSettingsDto extends createZodDto(updateSettingsRequestSchema) {}
class PreviewDto extends createZodDto(templatePreviewRequestSchema) {}

/** `/api/admin/settings`: every runtime setting, and the change. Admins only. */
@Controller('admin/settings')
@UseGuards(AdminGuard)
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Every setting value and who last changed each. */
  @Get()
  @Header('Cache-Control', 'no-store')
  get(): Promise<AdminSettingsResponse> {
    return this.read();
  }

  /**
   * Changes any subset of the settings, all or nothing. A value outside its bounds is a 400 with the
   * field's error. Every change is audited with its before and after values. `orderExpiryMinutes`
   * and `vatRates` only affect orders placed from now on, the others apply the next time they are read.
   */
  @Patch()
  @Header('Cache-Control', 'no-store')
  async update(
    @Body() body: UpdateSettingsDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminSettingsResponse> {
    await this.settings.updateMany(body, { type: 'admin', id: principal.id });
    return this.read();
  }

  private async read(): Promise<AdminSettingsResponse> {
    const [settings, changes] = await Promise.all([
      this.settings.getAll(),
      this.settings.lastChanges(),
    ]);
    const byKey = new Map(changes.map((change) => [change.key, change]));
    return {
      settings,
      entries: (Object.keys(settings) as (keyof typeof settings)[]).map((key) => ({
        key,
        updatedAt: byKey.get(key)?.updatedAt.toISOString() ?? null,
        updatedBy: byKey.get(key)?.updatedBy ?? null,
      })),
    };
  }
}

/** `/api/admin/templates`: the email templates, their editor, preview and reset. Admins only. */
@Controller('admin/templates')
@UseGuards(AdminGuard)
export class AdminTemplatesController {
  constructor(private readonly templates: EmailTemplatesService) {}

  /** Every email type with its template, allowed variables and default wording. */
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(): Promise<AdminTemplateListResponse> {
    return { templates: (await this.templates.list()).map(toAdminTemplate) };
  }

  /**
   * Renders the text being edited with sample data through the same renderer real emails use
   * (raw HTML off, values escaped, output sanitised). Saves nothing. Also lists what is wrong with
   * the text: an undeclared variable, or a required one missing.
   */
  @Post(':type/preview')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  preview(@Param('type') type: string, @Body() body: PreviewDto): TemplatePreviewResponse {
    const emailType = typeOf(type);
    const sample = EMAIL_SAMPLE_VARIABLES[emailType];
    return {
      ...this.templates.render(body, sample),
      issues: validateEmailTemplate(emailType, body),
      sample,
    };
  }

  /** Saves a template. An undeclared variable or a missing required one is a 400 naming the field. Audited with before and after. */
  @Put(':type')
  @Header('Cache-Control', 'no-store')
  async save(
    @Param('type') type: string,
    @Body() body: unknown,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTemplateResponse> {
    // The service checks the body with the shared schema of this email type.
    const template = await this.templates.update(typeOf(type), body, {
      type: 'admin',
      id: principal.id,
    });
    return { template: toAdminTemplate(template) };
  }

  /** Puts the default subject and body back. Audited with before and after. */
  @Post(':type/reset')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async reset(
    @Param('type') type: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTemplateResponse> {
    const template = await this.templates.reset(typeOf(type), { type: 'admin', id: principal.id });
    return { template: toAdminTemplate(template) };
  }
}

function typeOf(value: string) {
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
