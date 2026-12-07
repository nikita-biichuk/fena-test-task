import {
  Body,
  Controller,
  Header,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  IDEMPOTENCY_KEY_HEADER,
  createTicketRequestSchema,
  type CreateTicketResponse,
} from '@fena-test-task/shared';
import { originOf, type OriginRequest } from '../audit';
import { OptionalPrincipal, OptionalSessionGuard, type Principal } from '../auth';
import {
  IDEMPOTENT_REPLAYED_HEADER,
  IdempotencyService,
  type ReplayResponse,
} from '../../infrastructure/idempotency';
import { TicketsService } from './tickets.service';

class CreateTicketDto extends createZodDto(createTicketRequestSchema) {}

/** The only customer facing route: a ticket is written here and never read back. */
@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Open to guests and customers; needs an `Idempotency-Key`; 5 an hour per client (429 over it). */
  @Post()
  @HttpCode(201)
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'no-store')
  async create(
    @Body() body: CreateTicketDto,
    @Headers(IDEMPOTENCY_KEY_HEADER) keyHeader: string | undefined,
    @OptionalPrincipal() principal: Principal | undefined,
    @Req() request: OriginRequest,
    @Res({ passthrough: true }) response: ReplayResponse,
  ): Promise<CreateTicketResponse> {
    const idempotencyKey = this.idempotency.parseKey(keyHeader);
    const result = await this.tickets.create(principal, body, {
      idempotencyKey,
      origin: originOf(request),
    });
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.body;
  }
}
