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

@Controller('admin/settings')
@UseGuards(AdminGuard)
export class AdminSettingsController {
  constructor(private readonly settings: AdminSettingsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(): Promise<AdminSettingsResponse> {
    return this.settings.get();
  }

  /**
   * A value outside its bounds is a 400 with the field's error. `orderExpiryMinutes` and `vatRates`
   * only affect orders placed from now on, the others apply the next time they are read.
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

@Controller('admin/templates')
@UseGuards(AdminGuard)
export class AdminTemplatesController {
  constructor(private readonly templates: AdminTemplatesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(): Promise<AdminTemplateListResponse> {
    return this.templates.list();
  }

  /**
   * Uses the same renderer real emails use (raw HTML off, values escaped, output sanitised). Saves
   * nothing.
   */
  @Post(':type/preview')
  @CountAsRead()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  preview(@Param('type') type: string, @Body() body: PreviewDto): TemplatePreviewResponse {
    return this.templates.preview(type, body);
  }

  /** An undeclared variable or a missing required one is a 400 naming the field. */
  @Put(':type')
  @Header('Cache-Control', 'no-store')
  save(
    @Param('type') type: string,
    @Body() body: unknown,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTemplateResponse> {
    return this.templates.save(type, body, adminActor(principal));
  }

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
