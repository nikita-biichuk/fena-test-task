import { Injectable } from '@nestjs/common';
import type { Product, ProductCategory } from '@fena-test-task/shared';
import { DatabaseService } from '../database';
import { CatalogRepository } from './catalog.repository';
import { toRow, type ProductInput } from './catalog.mapper';
import type { ProductRow } from './catalog.schema';

/** Products as other modules see them. Other modules call this, never the table. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly repository: CatalogRepository,
    private readonly database: DatabaseService,
  ) {}

  /** Every product, by name. */
  async list(): Promise<Product[]> {
    return (await this.repository.listAll()).map(toProduct);
  }

  /** Finds a product by ID. */
  async findById(id: string): Promise<Product | null> {
    const row = await this.repository.findById(id);
    return row ? toProduct(row) : null;
  }

  /** The products with these IDs. Unknown IDs are simply missing. */
  async findByIds(ids: string[]): Promise<Product[]> {
    return (await this.repository.findByIds(ids)).map(toProduct);
  }

  /**
   * Locks the products (`FOR UPDATE`) in ascending ID order and returns them in that order. Only
   * call it inside `TransactionRunner.run`: the locks last until the transaction ends, and every
   * caller that locks several products must use this method so two carts cannot deadlock.
   */
  async lockForOrder(ids: string[]): Promise<Product[]> {
    if (!this.database.inTransaction) {
      throw new Error('Products can only be locked inside a transaction.');
    }
    return (await this.repository.lockByIds([...new Set(ids)])).map(toProduct);
  }

  /**
   * Takes units out of stock for a pending order. Call it for products locked by `lockForOrder`,
   * in ascending ID order. Returns false when the stock guard refused (not enough left).
   */
  reserveStock(productId: string, quantity: number): Promise<boolean> {
    return this.repository.reserveStock(productId, quantity);
  }

  /**
   * Puts the units of an expired or refunded order back into stock. Locks the products in
   * ascending ID order first (like `lockForOrder`), so it cannot deadlock with an order being
   * placed. Only call it inside `TransactionRunner.run`.
   */
  async releaseStock(items: readonly { productId: string; quantity: number }[]): Promise<void> {
    const sorted = [...items].sort((a, b) => (a.productId < b.productId ? -1 : 1));
    await this.lockForOrder(sorted.map((item) => item.productId));
    for (const item of sorted) await this.repository.releaseStock(item.productId, item.quantity);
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
