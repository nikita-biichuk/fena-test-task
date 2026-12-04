import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminProduct,
  type AdminProductListQuery,
  type AdminProductListResponse,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import type { AuditActor } from '../audit';
import { CatalogService, type ProductRecord } from '../catalog';
import { NotFoundError } from '../errors';
import { OrdersAdminService } from '../orders';

/**
 * The admin's view of products and the edit. The write (absolute stock under the order lock, audit)
 * is `CatalogService.updateByAdmin`; this service adds the units pending orders hold, for information.
 */
@Injectable()
export class AdminProductsService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly orders: OrdersAdminService,
  ) {}

  /** One page of products, each with the units pending orders hold. */
  async list(query: AdminProductListQuery): Promise<AdminProductListResponse> {
    const { products, total } = await this.catalog.listForAdmin(query);
    const held = await this.orders.pendingUnitsByProduct(products.map((product) => product.id));
    return {
      products: products.map((product) => toAdminProduct(product, held.get(product.id) ?? 0)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /** One product. 404 when there is none. */
  async get(id: string): Promise<AdminProduct> {
    const product = isUuid(id) ? await this.catalog.findRecord(id) : null;
    if (!product) throw new NotFoundError('Product not found.');
    return this.withHeld(product);
  }

  /** Edits a product. Absolute stock is set under the row lock orders use; the edit is audited. */
  async update(id: string, patch: UpdateProductRequest, actor: AuditActor): Promise<AdminProduct> {
    if (!isUuid(id)) throw new NotFoundError('Product not found.');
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
    priceList: product.priceList,
    inStock: product.inStock,
    allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
    heldByPendingOrders,
    updatedAt: product.updatedAt.toISOString(),
  };
}
