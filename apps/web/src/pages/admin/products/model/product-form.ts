import {
  MAX_PRODUCT_STOCK,
  PRODUCT_CATEGORIES,
  updateProductRequestSchema,
  type AdminProduct,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';
import { inputToMinor, minorToInput } from '@/shared/lib/format';

/** A field of the product form that can show a problem. */
export type FieldName = 'name' | 'shortDescription' | 'gbp' | 'eur' | 'inStock' | 'priceList';

/** The product form as text, the way the inputs hold it. */
export interface ProductFormValues {
  name: string;
  description: string;
  /** An empty text is "no category". */
  category: string;
  gbp: string;
  eur: string;
  stock: string;
  allowOversell: boolean;
}

/** What the form shows when a product is opened. */
export function valuesOf(product: AdminProduct): ProductFormValues {
  return {
    name: product.name,
    description: product.shortDescription,
    category: product.category ?? '',
    gbp: minorToInput(product.priceList.gbpMinor),
    eur: minorToInput(product.priceList.eurMinor),
    stock: String(product.inStock),
    allowOversell: product.allowSellingWhenOutOfStock,
  };
}

/** True when any field differs from the product, so Save is worth pressing. */
export function isDirty(values: ProductFormValues, product: AdminProduct): boolean {
  const start = valuesOf(product);
  return (
    values.name.trim() !== start.name ||
    values.description.trim() !== start.description ||
    values.category !== start.category ||
    values.gbp !== start.gbp ||
    values.eur !== start.eur ||
    values.stock !== start.stock ||
    values.allowOversell !== start.allowOversell
  );
}

const PRICE_MESSAGE = 'Enter a price such as 12.50, or leave it empty.';

/** The prices that changed, and the problems in the two price inputs. */
function diffPrices(values: ProductFormValues, product: AdminProduct) {
  const errors: Partial<Record<FieldName, string>> = {};
  const changes: NonNullable<UpdateProductRequest['priceList']> = {};
  const gbpMinor = inputToMinor(values.gbp);
  const eurMinor = inputToMinor(values.eur);
  if (gbpMinor === undefined) errors.gbp = PRICE_MESSAGE;
  else if (gbpMinor !== (product.priceList.gbpMinor ?? null)) changes.gbpMinor = gbpMinor;
  if (eurMinor === undefined) errors.eur = PRICE_MESSAGE;
  else if (eurMinor !== (product.priceList.eurMinor ?? null)) changes.eurMinor = eurMinor;
  if (gbpMinor === null && eurMinor === null) {
    errors.priceList = 'A product needs a price in at least one currency.';
  }
  return { changes, errors };
}

/** The new stock if it changed, or the problem with the text. An untouched stock is not validated. */
function diffStock(values: ProductFormValues, product: AdminProduct) {
  if (values.stock === String(product.inStock)) return {};
  const stockNumber = values.stock.trim() === '' ? Number.NaN : Number(values.stock);
  if (!Number.isInteger(stockNumber) || stockNumber < 0 || stockNumber > MAX_PRODUCT_STOCK) {
    return {
      error: `Enter a whole number from 0 to ${MAX_PRODUCT_STOCK.toLocaleString('en-GB')}.`,
    };
  }
  return { stock: stockNumber };
}

/**
 * Compares the form with the product. `request` holds only what changed and passed the shared
 * schema; it is `null` when anything is wrong, and `errors` then says where.
 */
export function diffProduct(values: ProductFormValues, product: AdminProduct) {
  const changes: UpdateProductRequest = {};
  if (values.name.trim() !== product.name) changes.name = values.name;
  if (values.description.trim() !== product.shortDescription) {
    changes.shortDescription = values.description;
  }
  const category =
    values.category === '' ? null : (values.category as (typeof PRODUCT_CATEGORIES)[number]);
  if (category !== product.category) changes.category = category;

  const prices = diffPrices(values, product);
  const errors = prices.errors;
  if (Object.keys(prices.changes).length > 0) changes.priceList = prices.changes;

  const stock = diffStock(values, product);
  if (stock.error) errors.inStock = stock.error;
  else if (stock.stock !== undefined) changes.inStock = stock.stock;
  if (values.allowOversell !== product.allowSellingWhenOutOfStock) {
    changes.allowSellingWhenOutOfStock = values.allowOversell;
  }

  const parsed = updateProductRequestSchema.safeParse(changes);
  if (!parsed.success) {
    Object.assign(errors, firstIssueByField(parsed.error, ['name', 'shortDescription'] as const));
  }
  const failed = Object.keys(errors).length > 0 || !parsed.success;
  return { request: failed || !parsed.success ? null : parsed.data, errors };
}
