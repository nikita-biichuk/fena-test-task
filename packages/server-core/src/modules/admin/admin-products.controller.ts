import { Body, Controller, Get, Header, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminProductListQuerySchema,
  updateProductRequestSchema,
  type AdminProductListResponse,
  type AdminProductResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, type Principal } from '../auth';
import { AdminProductsService } from './admin-products.service';
import { adminActor } from './admin-actor';

class ProductListQueryDto extends createZodDto(adminProductListQuerySchema) {}
class UpdateProductDto extends createZodDto(updateProductRequestSchema) {}

/** `/api/admin/products`: products, their stock screen and their edit. Admins only. */
@Controller('admin/products')
@UseGuards(AdminGuard)
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  /** One page of products, each with the units pending orders hold (for information). */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: ProductListQueryDto): Promise<AdminProductListResponse> {
    return this.products.list(query);
  }

  /** One product. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string): Promise<AdminProductResponse> {
    return { product: await this.products.get(id) };
  }

  /** Edits a product. `inStock` is the new absolute stock. Audited with before and after. */
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('id') id: string,
    @Body() body: UpdateProductDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminProductResponse> {
    return { product: await this.products.update(id, body, adminActor(principal)) };
  }
}
