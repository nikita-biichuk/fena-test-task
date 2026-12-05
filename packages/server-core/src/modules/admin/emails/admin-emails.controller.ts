import { Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminEmailListQuerySchema,
  type AdminEmailListResponse,
  type AdminEmailRetryResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminEmailsService } from './admin-emails.service';

class EmailListQueryDto extends createZodDto(adminEmailListQuerySchema) {}

/**
 * `/api/admin/emails`: the failed emails, read from the outbox table (so the list survives a Redis
 * flush), with a Retry. Admins only.
 */
@Controller('admin/emails')
@UseGuards(AdminGuard)
export class AdminEmailsController {
  constructor(private readonly emails: AdminEmailsService) {}

  /** One page of outbox rows with status `failed` and their last error. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: EmailListQueryDto): Promise<AdminEmailListResponse> {
    return this.emails.list(query);
  }

  /**
   * Moves a failed email back to `pending`: the relay queues it again and the worker sends the
   * content that was rendered the first time. 409 if the row is not `failed`.
   */
  @Post(':id/retry')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  retry(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminEmailRetryResponse> {
    return this.emails.retry(id, adminActor(principal));
  }
}
