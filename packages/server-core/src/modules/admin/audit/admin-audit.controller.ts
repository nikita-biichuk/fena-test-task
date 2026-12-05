import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { adminAuditListQuerySchema, type AdminAuditListResponse } from '@fena-test-task/shared';
import { AdminGuard } from '../../auth';
import { AdminAuditService } from './admin-audit.service';

class AuditListQueryDto extends createZodDto(adminAuditListQuerySchema) {}

/** `/api/admin/audit`: the audit log, filtered by category, actor, target and date. Admins only. */
@Controller('admin/audit')
@UseGuards(AdminGuard)
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  /** One page of audit rows, each with its metadata. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: AuditListQueryDto): Promise<AdminAuditListResponse> {
    return this.audit.list(query);
  }
}
