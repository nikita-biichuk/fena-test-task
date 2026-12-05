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
  templatePreviewRequestSchema,
  updateSettingsRequestSchema,
  type AdminSettingsResponse,
  type AdminTemplateListResponse,
  type AdminTemplateResponse,
  type TemplatePreviewResponse,
} from '@fena-test-task/shared';
import { CountAsRead } from '../../../infrastructure/security';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminSettingsService } from './admin-settings.service';
import { AdminTemplatesService } from './admin-templates.service';

class UpdateSettingsDto extends createZodDto(updateSettingsRequestSchema) {}
class PreviewDto extends createZodDto(templatePreviewRequestSchema) {}

/** `/api/admin/settings`: every runtime setting, and the change. Admins only. */
@Controller('admin/settings')
@UseGuards(AdminGuard)
export class AdminSettingsController {
  constructor(private readonly settings: AdminSettingsService) {}

  /** Every setting value and who last changed each. */
  @Get()
  @Header('Cache-Control', 'no-store')
  get(): Promise<AdminSettingsResponse> {
    return this.settings.get();
  }

  /**
   * Changes any subset of the settings, all or nothing. A value outside its bounds is a 400 with the
   * field's error. Every change is audited with its before and after values. `orderExpiryMinutes`
   * and `vatRates` only affect orders placed from now on, the others apply the next time they are read.
   */
  @Patch()
  @Header('Cache-Control', 'no-store')
  update(
    @Body() body: UpdateSettingsDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminSettingsResponse> {
    return this.settings.update(body, adminActor(principal));
  }
}

/** `/api/admin/templates`: the email templates, their editor, preview and reset. Admins only. */
@Controller('admin/templates')
@UseGuards(AdminGuard)
export class AdminTemplatesController {
  constructor(private readonly templates: AdminTemplatesService) {}

  /** Every email type with its template, allowed variables and default wording. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(): Promise<AdminTemplateListResponse> {
    return this.templates.list();
  }

  /**
   * Renders the text being edited with sample data through the same renderer real emails use
   * (raw HTML off, values escaped, output sanitised). Saves nothing. Also lists what is wrong with
   * the text: an undeclared variable, or a required one missing.
   */
  @Post(':type/preview')
  @CountAsRead()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  preview(@Param('type') type: string, @Body() body: PreviewDto): TemplatePreviewResponse {
    return this.templates.preview(type, body);
  }

  /** Saves a template. An undeclared variable or a missing required one is a 400 naming the field. Audited with before and after. */
  @Put(':type')
  @Header('Cache-Control', 'no-store')
  save(
    @Param('type') type: string,
    @Body() body: unknown,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTemplateResponse> {
    return this.templates.save(type, body, adminActor(principal));
  }

  /** Puts the default subject and body back. Audited with before and after. */
  @Post(':type/reset')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  reset(
    @Param('type') type: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTemplateResponse> {
    return this.templates.reset(type, adminActor(principal));
  }
}
