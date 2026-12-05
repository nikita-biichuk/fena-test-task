import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { dashboardQuerySchema, type DashboardResponse } from '@fena-test-task/shared';
import { AdminGuard } from '../../auth';
import { DashboardService } from './dashboard.service';

class DashboardQueryDto extends createZodDto(dashboardQuerySchema) {}

/** `/api/admin/dashboard`: the shop's numbers for the last 7 days, 30 days or all time. Admins only. */
@Controller('admin/dashboard')
@UseGuards(AdminGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** Orders by status, conversion, refund rate, failed emails and revenue per currency. */
  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Query() query: DashboardQueryDto): Promise<DashboardResponse> {
    return this.dashboard.dashboard(query.range);
  }
}
