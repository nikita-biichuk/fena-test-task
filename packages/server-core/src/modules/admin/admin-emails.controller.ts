import { Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminEmailListQuerySchema,
  isUuid,
  type AdminEmailListResponse,
  type AdminEmailRetryResponse,
  type AdminFailedEmail,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, type Principal } from '../auth';
import { NotFoundError } from '../errors';
import { OutboxService, type OutboxEntry } from '../notifications';
import { adminActor } from './admin-actor';

class EmailListQueryDto extends createZodDto(adminEmailListQuerySchema) {}

/**
 * `/api/admin/emails`: the failed emails, read from the outbox table (so the list survives a Redis
 * flush), with a Retry. Admins only.
 */
@Controller('admin/emails')
@UseGuards(AdminGuard)
export class AdminEmailsController {
  constructor(private readonly outbox: OutboxService) {}

  /** One page of outbox rows with status `failed` and their last error. */
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Query() query: EmailListQueryDto): Promise<AdminEmailListResponse> {
    const { emails, total } = await this.outbox.pageFailed(query);
    return {
      emails: emails.map(toFailedEmail),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /**
   * Moves a failed email back to `pending`: the relay queues it again and the worker sends the
   * content that was rendered the first time. 409 if the row is not `failed`.
   */
  @Post(':id/retry')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async retry(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminEmailRetryResponse> {
    if (!isUuid(id)) throw new NotFoundError('Email not found.');
    const email = await this.outbox.retry(id, adminActor(principal));
    return { email: { id: email.id, status: email.status } };
  }
}

function toFailedEmail(entry: OutboxEntry): AdminFailedEmail {
  return {
    id: entry.id,
    type: entry.type,
    to: entry.to,
    attempts: entry.attempts,
    lastError: entry.lastError,
    target: entry.target,
    createdAt: entry.createdAt.toISOString(),
    failedAt: entry.failedAt?.toISOString() ?? null,
  };
}
