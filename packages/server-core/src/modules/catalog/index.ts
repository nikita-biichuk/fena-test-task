// Public surface of the catalog module.
/** Catalog module. */
export { CatalogModule } from './catalog.module';
/** Lists, finds and upserts products. */
export { CatalogService } from './catalog.service';
/** Input to upsert a product. */
export type { ProductInput } from './catalog.service';
/** Upserts the seed products. */
export { seedProducts } from './catalog.seed';
