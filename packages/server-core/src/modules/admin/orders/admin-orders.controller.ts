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

@Controller('admin/orders')
@UseGuards(AdminGuard)
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: OrderListQueryDto): Promise<AdminOrderListResponse> {
    return this.orders.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string): Promise<AdminOrderDetail> {
    return this.orders.detail(id);
  }
}

@Controller('admin/transactions')
@UseGuards(AdminGuard)
export class AdminTransactionsController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: TransactionListQueryDto): Promise<AdminTransactionListResponse> {
    return this.orders.transactions(query);
  }
}
