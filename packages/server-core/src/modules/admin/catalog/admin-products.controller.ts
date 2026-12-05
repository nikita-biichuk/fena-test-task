import {
  Body,
  Controller,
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
  adminProductListQuerySchema,
  createProductRequestSchema,
  updateProductRequestSchema,
  type AdminProductListResponse,
  type AdminProductResponse,
} from '@fena-test-task/shared';
import { AdminGuard, CurrentPrincipal, adminActor, type Principal } from '../../auth';
import { AdminProductsService } from './admin-products.service';

class ProductListQueryDto extends createZodDto(adminProductListQuerySchema) {}
class CreateProductDto extends createZodDto(createProductRequestSchema) {}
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

  /** 409 `PRODUCT_NAME_TAKEN` for a name another product has, in any letter case. */
  @Post()
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  async create(
    @Body() body: CreateProductDto,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AdminProductResponse> {
    return { product: await this.products.create(body, adminActor(principal)) };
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
