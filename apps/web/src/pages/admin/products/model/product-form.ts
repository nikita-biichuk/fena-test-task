import {
  MAX_PRODUCT_STOCK,
  PRODUCT_CATEGORIES,
  updateProductRequestSchema,
  type AdminProduct,
  type ProductIconKey,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';
import { inputToMinor, minorToInput } from '@/shared/lib/format';

export type FieldName = 'name' | 'shortDescription' | 'gbp' | 'eur' | 'inStock' | 'priceList';

export interface ProductFormValues {
  name: string;
  description: string;
  category: string;
  /** A curated key, or `''` for none. */
  icon: string;
  gbp: string;
  eur: string;
  stock: string;
  allowOversell: boolean;
}

export function valuesOf(product: AdminProduct): ProductFormValues {
  return {
    name: product.name,
    description: product.shortDescription,
    category: product.category ?? '',
    icon: product.icon ?? '',
    gbp: minorToInput(product.priceList.gbpMinor),
    eur: minorToInput(product.priceList.eurMinor),
    stock: String(product.inStock),
    allowOversell: product.allowSellingWhenOutOfStock,
  };
}

export function isDirty(values: ProductFormValues, product: AdminProduct): boolean {
  const start = valuesOf(product);
  return (
    values.name.trim() !== start.name ||
    values.description.trim() !== start.description ||
    values.category !== start.category ||
    values.icon !== start.icon ||
    values.gbp !== start.gbp ||
    values.eur !== start.eur ||
    values.stock !== start.stock ||
    values.allowOversell !== start.allowOversell
  );
}

export const PRICE_MESSAGE = 'Enter a price such as 12.50, or leave it empty.';
export const NO_PRICE_MESSAGE = 'A product needs a price in at least one currency.';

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
    errors.priceList = NO_PRICE_MESSAGE;
  }
  return { changes, errors };
}

export const STOCK_MESSAGE = `Enter a whole number from 0 to ${MAX_PRODUCT_STOCK.toLocaleString('en-GB')}.`;

/** The stock text as a number, or `undefined` when it is not a whole number in range. */
export function parseStock(text: string): number | undefined {
  const stockNumber = text.trim() === '' ? Number.NaN : Number(text);
  const valid =
    Number.isInteger(stockNumber) && stockNumber >= 0 && stockNumber <= MAX_PRODUCT_STOCK;
  return valid ? stockNumber : undefined;
}

/** An untouched stock is not validated. */
function diffStock(values: ProductFormValues, product: AdminProduct) {
  if (values.stock === String(product.inStock)) return {};
  const stock = parseStock(values.stock);
  return stock === undefined ? { error: STOCK_MESSAGE } : { stock };
}

/** Returns the changed fields as `request` (null when invalid) and `errors` by field. */
export function diffProduct(values: ProductFormValues, product: AdminProduct) {
  const changes: UpdateProductRequest = {};
  if (values.name.trim() !== product.name) changes.name = values.name;
  if (values.description.trim() !== product.shortDescription) {
    changes.shortDescription = values.description;
  }
  const category =
    values.category === '' ? null : (values.category as (typeof PRODUCT_CATEGORIES)[number]);
  if (category !== product.category) changes.category = category;
  if (values.icon !== (product.icon ?? '')) {
    changes.icon = values.icon === '' ? null : (values.icon as ProductIconKey);
  }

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
  return {
    request: parsed.success && Object.keys(errors).length === 0 ? parsed.data : null,
    errors,
  };
}
