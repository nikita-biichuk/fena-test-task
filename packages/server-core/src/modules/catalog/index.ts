// Public surface of the catalog module.
/** Catalog module. */
export { CatalogModule } from './catalog.module';
/** The public product list route, loaded by the API only. */
export { CatalogHttpModule } from './catalog-http.module';
/** Lists, finds, locks and reserves stock of products. */
export { CatalogService } from './catalog.service';
/** A product with the time the admin page shows. */
export type { ProductRecord } from './catalog.service';
/** Input to upsert a product. */
export type { ProductInput } from './catalog.mapper';
/** Upserts the seed products. */
export { seedProducts } from './catalog.seed';
/** Availability rule: whether `quantity` units can be reserved. */
export { hasStockFor } from './domain/availability';
