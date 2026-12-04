import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { COUNTRIES, type ProductListResponse } from '@fena-test-task/shared';
import { OptionalPrincipal, OptionalSessionGuard, type Principal } from '../auth';
import { ProductListingService } from './product-listing.service';

class ProductListQueryDto extends createZodDto(
  z.object({ country: z.enum(COUNTRIES).default('GB') }),
) {}

/** The product list under `/api/products`. */
@Controller('products')
export class CatalogController {
  constructor(private readonly listing: ProductListingService) {}

  /**
   * Every product with its VAT inclusive unit price. A logged in customer always gets their own
   * currency and country. A guest (or an admin) gets the `country` they picked, GB by default.
   */
  @Get()
  @UseGuards(OptionalSessionGuard)
  @Header('Cache-Control', 'private, no-cache')
  list(
    @Query() query: ProductListQueryDto,
    @OptionalPrincipal() principal: Principal | undefined,
  ): Promise<ProductListResponse> {
    return this.listing.listForShopper(principal, query.country);
  }
}
