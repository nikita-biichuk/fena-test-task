import { Body, Controller, Get, Header, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminCustomerListQuerySchema,
  updateCustomerRequestSchema,
  type AdminCustomerListResponse,
  type AdminCustomerResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, type Principal } from '../auth';
import { AdminCustomersService } from './admin-customers.service';
import { adminActor } from './admin-actor';

class CustomerListQueryDto extends createZodDto(adminCustomerListQuerySchema) {}
class UpdateCustomerDto extends createZodDto(updateCustomerRequestSchema) {}

/** `/api/admin/customers`: customers and their edit. Admins only. */
@Controller('admin/customers')
@UseGuards(AdminGuard)
export class AdminCustomersController {
  constructor(private readonly customers: AdminCustomersService) {}

  /** One page of customers. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: CustomerListQueryDto): Promise<AdminCustomerListResponse> {
    return this.customers.list(query);
  }

  /** One customer. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.get(id) };
  }

  /**
   * Edits name, email, delivery country and currency. Country and currency cannot change while the
   * customer has a pending order: 409 `CUSTOMER_HAS_PENDING_ORDER` with the reason. Audited with before and after.
   */
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('id') id: string,
    @Body() body: UpdateCustomerDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminCustomerResponse> {
    return { customer: await this.customers.update(id, body, adminActor(principal)) };
  }
}
