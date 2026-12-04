import { Injectable } from '@nestjs/common';
import type {
  AdminProductListQuery,
  AuditMetadata,
  Product,
  ProductCategory,
  UpdateProductRequest,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { DatabaseService, isUniqueViolation, TransactionRunner } from '../database';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import { CatalogRepository } from './catalog.repository';
import { toRow, type ProductInput } from './catalog.mapper';
import type { ProductRow } from './catalog.schema';

/** A product with the time the admin page shows. */
export interface ProductRecord extends Product {
  updatedAt: Date;
}

/** Products as other modules see them. Other modules call this, never the table. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly repository: CatalogRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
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

  /** One page of products for the admin page, and how many match in all. */
  async listForAdmin(
    query: AdminProductListQuery,
  ): Promise<{ products: ProductRecord[]; total: number }> {
    const { rows, total } = await this.repository.listForAdmin(query);
    return { products: rows.map(toRecord), total };
  }

  /** One product with the time the admin page shows, or null. */
  async findRecord(id: string): Promise<ProductRecord | null> {
    const row = await this.repository.findById(id);
    return row ? toRecord(row) : null;
  }

  /**
   * An admin edits a product: name, description, category, prices (`null` removes a price), the
   * stock as an absolute number, and whether it may be sold out of stock. The row is locked the way
   * an order locks it (`lockForOrder`), so the new stock is not mixed with an order reserving units
   * at the same moment: whichever comes second sees the other's result. The edit is audited with its
   * before and after values in the same transaction. A product keeps a price in at least one
   * currency (400), and a name another product has is a 409.
   */
  async updateByAdmin(
    id: string,
    patch: UpdateProductRequest,
    actor: AuditActor,
  ): Promise<ProductRecord> {
    return this.transactions.run(async () => {
      const [current] = await this.repository.lockByIds([id]);
      if (!current) throw new NotFoundError('Product not found.');

      const next = {
        name: patch.name ?? current.name,
        shortDescription: patch.shortDescription ?? current.shortDescription,
        category: patch.category !== undefined ? patch.category : current.category,
        priceGbpMinor:
          patch.priceList?.gbpMinor !== undefined
            ? patch.priceList.gbpMinor
            : current.priceGbpMinor,
        priceEurMinor:
          patch.priceList?.eurMinor !== undefined
            ? patch.priceList.eurMinor
            : current.priceEurMinor,
        inStock: patch.inStock ?? current.inStock,
        allowSellingWhenOutOfStock:
          patch.allowSellingWhenOutOfStock ?? current.allowSellingWhenOutOfStock,
      };
      if (next.priceGbpMinor === null && next.priceEurMinor === null) {
        throw new ValidationError([
          { path: 'priceList', message: 'A product needs a price in at least one currency.' },
        ]);
      }
      const changes: NonNullable<AuditMetadata['changes']> = {};
      for (const field of Object.keys(next) as (keyof typeof next)[]) {
        if (current[field] !== next[field])
          changes[field] = { from: current[field], to: next[field] };
      }
      if (Object.keys(changes).length === 0) return toRecord(current);

      let updated;
      try {
        updated = await this.repository.updateFields(id, next);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictError('Another product already has this name.', {
            code: 'PRODUCT_NAME_TAKEN',
          });
        }
        throw error;
      }
      if (!updated) throw new NotFoundError('Product not found.');
      await this.audit.record({
        action: 'product.updated',
        actor,
        target: { type: 'product', id },
        metadata: { changes },
      });
      return toRecord(updated);
    });
  }

  /** Creates the product, or updates the descriptive fields of the one with this name. */
  async upsertByName(input: ProductInput): Promise<Product> {
    return toProduct(await this.repository.upsertByName(toRow(input)));
  }
}

function toRecord(row: ProductRow): ProductRecord {
  return { ...toProduct(row), updatedAt: row.updatedAt };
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
