import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminCustomerListQuerySchema,
  suspendCustomerRequestSchema,
  updateCustomerRequestSchema,
  type AdminCustomerListResponse,
  type AdminCustomerResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminCustomersService } from './admin-customers.service';

class CustomerListQueryDto extends createZodDto(adminCustomerListQuerySchema) {}
class UpdateCustomerDto extends createZodDto(updateCustomerRequestSchema) {}
class SuspendCustomerDto extends createZodDto(suspendCustomerRequestSchema) {}

@Controller('admin/customers')
@UseGuards(AdminGuard)
export class AdminCustomersController {
  constructor(private readonly customers: AdminCustomersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: CustomerListQueryDto): Promise<AdminCustomerListResponse> {
    return this.customers.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.get(id) };
  }

  /** Country and currency are locked by a pending order (409 `CUSTOMER_HAS_PENDING_ORDER`). */
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('id') id: string,
    @Body() body: UpdateCustomerDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.update(id, body, adminActor(principal)) };
  }

  /** The reason is required. Ends every session of the customer. */
  @Post(':id/suspend')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async suspend(
    @Param('id') id: string,
    @Body() body: SuspendCustomerDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.suspend(id, body.reason, adminActor(principal)) };
  }

  @Post(':id/unsuspend')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async unsuspend(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.unsuspend(id, adminActor(principal)) };
  }

  /** Anonymises the account (409 while an order waits for payment or a refund is open). */
  @Delete(':id')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async delete(
    @Param('id') id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.delete(id, adminActor(principal)) };
  }
}
