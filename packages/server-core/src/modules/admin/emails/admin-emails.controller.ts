import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createZodDto } from 'nestjs-zod';
import {
  adminEmailListQuerySchema,
  adminEmailRetryAllBodySchema,
  type AdminEmailRetryAllResponse,
  type AdminEmailListResponse,
  type AdminEmailRetryResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminEmailsService } from './admin-emails.service';

class EmailListQueryDto extends createZodDto(adminEmailListQuerySchema) {}
class RetryAllBodyDto extends createZodDto(adminEmailRetryAllBodySchema) {}

/** Read from the outbox table, so the list survives a Redis flush. */
@Controller('admin/emails')
@UseGuards(AdminGuard)
export class AdminEmailsController {
  constructor(private readonly emails: AdminEmailsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: EmailListQueryDto): Promise<AdminEmailListResponse> {
    return this.emails.list(query);
  }

  /** A burst of clicks is a mistake, not a use: each call already moves up to 200 emails. */
  @Post('retry-all')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  retryAll(
    @Body() body: RetryAllBodyDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminEmailRetryAllResponse> {
    return this.emails.retryAll(body, adminActor(principal));
  }

  /** Queues the failed email again. */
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
