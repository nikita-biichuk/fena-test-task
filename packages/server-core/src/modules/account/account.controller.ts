import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Patch,
  Res,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  deleteAccountRequestSchema,
  updateAccountRequestSchema,
  type AccountOverview,
  type AccountResponse,
} from '@fena-test-task/shared';
import {
  clearSessionCookie,
  CurrentPrincipal,
  CustomerGuard,
  type CookieResponse,
  type Principal,
} from '../auth';
import { AppConfig } from '../../infrastructure/config';
import { AccountOverviewService } from './account-overview.service';
import { AccountService } from './account.service';

class UpdateAccountDto extends createZodDto(updateAccountRequestSchema) {}
class DeleteAccountDto extends createZodDto(deleteAccountRequestSchema) {}

/** The logged in customer's own data; nothing here takes a customer ID. */
@Controller('account')
@UseGuards(CustomerGuard)
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly overview: AccountOverviewService,
    private readonly config: AppConfig,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@CurrentPrincipal() principal: Principal): Promise<AccountResponse> {
    return { account: await this.account.get(principal) };
  }

  /** Country and currency are locked by a pending order (409 `CUSTOMER_HAS_PENDING_ORDER`, with `pendingOrderId`). */
  @Patch()
  @Header('Cache-Control', 'no-store')
  async update(
    @CurrentPrincipal() principal: Principal,
    @Body() body: UpdateAccountDto,
  ): Promise<AccountResponse> {
    return { account: await this.account.update(principal, body) };
  }

  /** The body carries the account's email as the confirmation; the session ends with the account. */
  @Delete()
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async delete(
    @CurrentPrincipal() principal: Principal,
    @Body() body: DeleteAccountDto,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<void> {
    await this.account.delete(principal, body.email);
    clearSessionCookie(response, this.config);
  }

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  getOverview(@CurrentPrincipal() principal: Principal): Promise<AccountOverview> {
    return this.overview.overviewOf(principal.id);
  }
}
