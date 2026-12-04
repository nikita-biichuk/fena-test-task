import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { SettingsModule } from '../settings';
import { CatalogController } from './catalog.controller';
import { CatalogModule } from './catalog.module';
import { ProductListingService } from './product-listing.service';

/** The public product list under `/api/products`. Loaded by the API process only. */
@Module({
  imports: [AuthModule, CatalogModule, CustomersModule, SettingsModule],
  controllers: [CatalogController],
  providers: [ProductListingService],
})
export class CatalogHttpModule {}
