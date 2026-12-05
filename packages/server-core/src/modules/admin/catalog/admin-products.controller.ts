import { Body, Controller, Get, Header, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  adminProductListQuerySchema,
  updateProductRequestSchema,
  type AdminProductListResponse,
  type AdminProductResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminProductsService } from './admin-products.service';

class ProductListQueryDto extends createZodDto(adminProductListQuerySchema) {}
class UpdateProductDto extends createZodDto(updateProductRequestSchema) {}

@Controller('admin/products')
@UseGuards(AdminGuard)
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: ProductListQueryDto): Promise<AdminProductListResponse> {
    return this.products.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string): Promise<AdminProductResponse> {
    return { product: await this.products.get(id) };
  }

  /** `inStock` is the new absolute stock. */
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
