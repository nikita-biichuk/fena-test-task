import { Injectable } from '@nestjs/common';
import {
  priceIn,
  type OrderItemInput,
  type Product,
  type ProductCategory,
  type Quote,
  type Settings,
} from '@fena-test-task/shared';
import { CatalogService, hasStockFor } from '../catalog';
import { CouponsService, type UsableCoupon } from '../coupons';
import { ValidationError } from '../../infrastructure/errors';
import { firstLineQuantityIssue } from './domain/line-quantity';
import { priceOrder } from './domain/pricing';
import { buildQuote } from './domain/quote';
import { OutOfStockError, PriceUnavailableError, ProductNotFoundError } from './orders.errors';
import type { QuoteShopper } from './shopper.service';

/** A priced cart together with the locked products it was priced from. */
export interface PreparedOrder {
  quote: Quote;
  /** In ascending product ID order, as locked. */
  products: Product[];
  coupon: UsableCoupon | null;
}

interface PricedItem {
  product: Product;
  quantity: number;
  unitPriceMinor: number;
}

/** Looks a cart up in the catalog and prices it for one shopper. */
@Injectable()
export class OrderPricingService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
  ) {}

  /**
   * Prices the cart. With `lock` the products are locked in ascending ID order and the coupon
   * row after them, for placing an order; without it nothing is held.
   */
  async prepare(
    shopper: QuoteShopper,
    items: readonly OrderItemInput[],
    couponCode: string | undefined,
    lock: boolean,
    settings: Settings,
  ): Promise<PreparedOrder> {
    const quantityIssue = firstLineQuantityIssue(items, settings.maxQuantityPerLine);
    if (quantityIssue) throw new ValidationError([quantityIssue]);

    const products = await this.findProducts(items, lock);
    const priced = this.priceItems(products, items, shopper);
    for (const { product, quantity } of priced) {
      if (!hasStockFor(product, quantity)) throw new OutOfStockError(product.id, product.name);
    }

    const coupon =
      couponCode && shopper.customer
        ? await this.coupons.use({
            customerId: shopper.customer.id,
            code: couponCode,
            lineCategories: priced.map(({ product }) => product.category as ProductCategory | null),
            lock,
            guest: shopper.guest,
          })
        : null;

    const vatRatePercent = settings.vatRates[shopper.country];
    const { lines, totals } = priceOrder({
      lines: priced.map(({ product, quantity, unitPriceMinor }) => ({
        productId: product.id,
        name: product.name,
        category: product.category,
        unitPriceMinor,
        quantity,
      })),
      vatRatePercent,
      coupon,
    });
    const quote = buildQuote({
      currency: shopper.currency,
      country: shopper.country,
      vatRatePercent,
      coupon,
      lines,
      totals,
    });
    return { quote, products, coupon };
  }

  private async findProducts(items: readonly OrderItemInput[], lock: boolean): Promise<Product[]> {
    const ids = items.map((item) => item.productId);
    if (lock) return this.catalog.lockForOrder(ids);
    return (await this.catalog.findByIds(ids)).sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  private priceItems(
    products: Product[],
    items: readonly OrderItemInput[],
    shopper: QuoteShopper,
  ): PricedItem[] {
    const byId = new Map(products.map((product) => [product.id, product]));
    return items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new ProductNotFoundError(item.productId);
      const unitPriceMinor = priceIn(product.priceList, shopper.currency);
      if (unitPriceMinor === null) {
        throw new PriceUnavailableError(product.id, product.name, shopper.currency);
      }
      return { product, quantity: item.quantity, unitPriceMinor };
    });
  }
}
