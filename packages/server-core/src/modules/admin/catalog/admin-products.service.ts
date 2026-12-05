import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminProduct,
  type AdminProductListQuery,
  type AdminProductListResponse,
  type CreateProductRequest,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { CatalogService, type ProductRecord } from '../../catalog';
import { NotFoundError, requireUuid } from '../../../infrastructure/errors';
import { OrdersAdminService } from '../../orders';

/** Adds the units pending orders hold (information) to `CatalogService.updateByAdmin`'s write. */
@Injectable()
export class AdminProductsService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly orders: OrdersAdminService,
  ) {}

  async list(query: AdminProductListQuery): Promise<AdminProductListResponse> {
    const { items, nextCursor, prevCursor } = await this.catalog.listForAdmin(query);
    const held = await this.orders.pendingUnitsByProduct(items.map((product) => product.id));
    return {
      items: items.map((product) => toAdminProduct(product, held.get(product.id) ?? 0)),
      nextCursor,
      prevCursor,
    };
  }

  async get(id: string): Promise<AdminProduct> {
    const product = isUuid(id) ? await this.catalog.findRecord(id) : null;
    if (!product) throw new NotFoundError('Product not found.');
    return this.withHeld(product);
  }

  async create(input: CreateProductRequest, actor: AuditActor): Promise<AdminProduct> {
    return this.withHeld(await this.catalog.createByAdmin(input, actor));
  }

  async update(id: string, patch: UpdateProductRequest, actor: AuditActor): Promise<AdminProduct> {
    requireUuid(id, 'Product not found.');
    return this.withHeld(await this.catalog.updateByAdmin(id, patch, actor));
  }

  private async withHeld(product: ProductRecord): Promise<AdminProduct> {
    const held = await this.orders.pendingUnitsByProduct([product.id]);
    return toAdminProduct(product, held.get(product.id) ?? 0);
  }
}

function toAdminProduct(product: ProductRecord, heldByPendingOrders: number): AdminProduct {
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription,
    category: product.category,
    icon: product.icon,
    priceList: product.priceList,
    inStock: product.inStock,
    allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
    heldByPendingOrders,
    updatedAt: product.updatedAt.toISOString(),
  };
}
