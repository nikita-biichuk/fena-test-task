import { Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminTicketListQuerySchema,
  type AdminTicketCounts,
  type AdminTicketListResponse,
  type AdminTicketResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { TicketsAdminService } from '../../tickets';

class AdminTicketListQueryDto extends createZodDto(adminTicketListQuerySchema) {}

/** Thin: reads and the two audited writes are `TicketsAdminService`. */
@Controller('admin/tickets')
@UseGuards(AdminGuard)
export class AdminTicketsController {
  constructor(private readonly tickets: TicketsAdminService) {}

  /** `status` is `open` (the default), `closed` or `all`; newest first. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: AdminTicketListQueryDto): Promise<AdminTicketListResponse> {
    return this.tickets.list(query);
  }

  /** The nav badge and the dashboard read the open count here. */
  @Get('counts')
  @Header('Cache-Control', 'no-store')
  counts(): Promise<AdminTicketCounts> {
    return this.tickets.countOpen();
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string): Promise<AdminTicketResponse> {
    return { ticket: await this.tickets.get(id) };
  }

  /** 409 `TICKET_ALREADY_CLOSED` if it is not open. */
  @Post(':id/close')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async close(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTicketResponse> {
    return { ticket: await this.tickets.close(id, adminActor(principal)) };
  }

  /** 409 `TICKET_NOT_CLOSED` if it is not closed, `TICKET_ANONYMISED` if its text is gone. */
  @Post(':id/reopen')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async reopen(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminTicketResponse> {
    return { ticket: await this.tickets.reopen(id, adminActor(principal)) };
  }
}
