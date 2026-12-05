import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { adminAuditListQuerySchema, type AdminAuditListResponse } from '@fena-test-task/shared';
import { AdminGuard } from '../../auth';
import { AdminAuditService } from './admin-audit.service';

class AuditListQueryDto extends createZodDto(adminAuditListQuerySchema) {}

@Controller('admin/audit')
@UseGuards(AdminGuard)
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: AuditListQueryDto): Promise<AdminAuditListResponse> {
    return this.audit.list(query);
  }
}
