import { Injectable } from '@nestjs/common';
import type {
  AdminProductErrorCode,
  AdminProductListQuery,
  ListPage,
  Product,
  ProductCategory,
  UpdateProductRequest,
} from '@fena-test-task/shared';
import { AuditService, changesBetween, type AuditActor } from '../audit';
import {
  DatabaseService,
  isUniqueViolation,
  TransactionRunner,
} from '../../infrastructure/database';
import { ConflictError, NotFoundError, ValidationError } from '../../infrastructure/errors';
import { CatalogRepository } from './catalog.repository';
import { toRow, type ProductInput } from './catalog.mapper';
import type { ProductRow } from './catalog.schema';

export interface ProductRecord extends Product {
  updatedAt: Date;
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly repository: CatalogRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<Product[]> {
    return (await this.repository.listAll()).map(toProduct);
  }

  async findById(id: string): Promise<Product | null> {
    const row = await this.repository.findById(id);
    return row ? toProduct(row) : null;
  }

  async findByIds(ids: string[]): Promise<Product[]> {
    return (await this.repository.findByIds(ids)).map(toProduct);
  }

  /** Locks products in ascending ID order so two carts cannot deadlock. */
  async lockForOrder(ids: string[]): Promise<Product[]> {
    if (!this.database.inTransaction) {
      throw new Error('Products can only be locked inside a transaction.');
    }
    return (await this.repository.lockByIds([...new Set(ids)])).map(toProduct);
  }

  /** Reserves stock for products locked by `lockForOrder`; false when the stock guard refused. */
  reserveStock(productId: string, quantity: number): Promise<boolean> {
    return this.repository.reserveStock(productId, quantity);
  }

  /** Returns stock, locking in ascending ID order first like `lockForOrder`. */
  async releaseStock(items: readonly { productId: string; quantity: number }[]): Promise<void> {
    const sorted = [...items].sort((a, b) => (a.productId < b.productId ? -1 : 1));
    await this.lockForOrder(sorted.map((item) => item.productId));
    for (const item of sorted) await this.repository.releaseStock(item.productId, item.quantity);
  }

  async listForAdmin(query: AdminProductListQuery): Promise<ListPage<ProductRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  async findRecord(id: string): Promise<ProductRecord | null> {
    const row = await this.repository.findById(id);
    return row ? toRecord(row) : null;
  }

  /** Updates a product under the row lock an order takes, audited with before and after values. */
  async updateByAdmin(
    id: string,
    patch: UpdateProductRequest,
    actor: AuditActor,
  ): Promise<ProductRecord> {
    return this.transactions.run(async () => {
      const [current] = await this.repository.lockByIds([id]);
      if (!current) throw new NotFoundError('Product not found.');

      const next = applyPatch(current, patch);
      if (next.priceGbpMinor === null && next.priceEurMinor === null) {
        throw new ValidationError([
          { path: 'priceList', message: 'A product needs a price in at least one currency.' },
        ]);
      }
      const changes = changesBetween(current, next, Object.keys(next) as (keyof typeof next)[]);
      if (Object.keys(changes).length === 0) return toRecord(current);

      const updated = await this.writeFields(id, next);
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

  /** A product name that another product already has is a 409. */
  private async writeFields(id: string, next: ProductFields) {
    try {
      return await this.repository.updateFields(id, next);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError('Another product already has this name.', {
          code: 'PRODUCT_NAME_TAKEN' satisfies AdminProductErrorCode,
        });
      }
      throw error;
    }
  }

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

type ProductFields = Required<Parameters<CatalogRepository['updateFields']>[1]>;

/** The product as it will be stored: the fields the patch names, the rest as they are. */
function applyPatch(current: ProductRow, patch: UpdateProductRequest): ProductFields {
  return {
    name: patch.name ?? current.name,
    shortDescription: patch.shortDescription ?? current.shortDescription,
    category: patch.category !== undefined ? patch.category : current.category,
    priceGbpMinor:
      patch.priceList?.gbpMinor !== undefined ? patch.priceList.gbpMinor : current.priceGbpMinor,
    priceEurMinor:
      patch.priceList?.eurMinor !== undefined ? patch.priceList.eurMinor : current.priceEurMinor,
    inStock: patch.inStock ?? current.inStock,
    allowSellingWhenOutOfStock:
      patch.allowSellingWhenOutOfStock ?? current.allowSellingWhenOutOfStock,
  };
}
