import { Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminOrderListQuerySchema,
  adminTransactionListQuerySchema,
  type AdminOrderDetail,
  type AdminOrderListResponse,
  type AdminTransactionListResponse,
} from '@fena-test-task/shared';
import { AdminGuard } from '../../auth';
import { AdminOrdersService } from './admin-orders.service';

class OrderListQueryDto extends createZodDto(adminOrderListQuerySchema) {}
class TransactionListQueryDto extends createZodDto(adminTransactionListQuerySchema) {}

/** `/api/admin/orders`: every order, filtered, searched, sorted and paged on the server. Admins only. */
@Controller('admin/orders')
@UseGuards(AdminGuard)
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  /** One page of orders. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: OrderListQueryDto): Promise<AdminOrderListResponse> {
    return this.orders.list(query);
  }

  /** One order with lines, totals, payment attempts, refund and the full timeline. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string): Promise<AdminOrderDetail> {
    return this.orders.detail(id);
  }
}

/** `/api/admin/transactions`: every payment attempt. Admins only. */
@Controller('admin/transactions')
@UseGuards(AdminGuard)
export class AdminTransactionsController {
  constructor(private readonly orders: AdminOrdersService) {}

  /** One page of payment attempts. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: TransactionListQueryDto): Promise<AdminTransactionListResponse> {
    return this.orders.transactions(query);
  }
}
