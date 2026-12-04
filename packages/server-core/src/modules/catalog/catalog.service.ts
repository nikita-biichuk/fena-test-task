import { Injectable } from '@nestjs/common';
import type { Product, ProductCategory } from '@fena-test-task/shared';
import { CatalogRepository } from './catalog.repository';
import { toRow, type ProductInput } from './catalog.mapper';
import type { ProductRow } from './catalog.schema';

/** Products as other modules see them. Other modules call this, never the table. */
@Injectable()
export class CatalogService {
  constructor(private readonly repository: CatalogRepository) {}

  /** Every product, by name. */
  async list(): Promise<Product[]> {
    return (await this.repository.listAll()).map(toProduct);
  }

  /** Finds a product by ID. */
  async findById(id: string): Promise<Product | null> {
    const row = await this.repository.findById(id);
    return row ? toProduct(row) : null;
  }

  /** Creates the product, or updates the descriptive fields of the one with this name. */
  async upsertByName(input: ProductInput): Promise<Product> {
    return toProduct(await this.repository.upsertByName(toRow(input)));
  }
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    shortDescription: row.shortDescription,
    inStock: row.inStock,
    allowSellingWhenOutOfStock: row.allowSellingWhenOutOfStock,
    category: row.category as ProductCategory | null,
    priceList: {
      ...(row.priceGbpMinor !== null ? { gbpMinor: row.priceGbpMinor } : {}),
      ...(row.priceEurMinor !== null ? { eurMinor: row.priceEurMinor } : {}),
    },
  };
}
