import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';

/** Products of the shop. The HTTP list lives in `CatalogHttpModule`. */
@Module({
  imports: [AuditModule],
  providers: [CatalogRepository, CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
