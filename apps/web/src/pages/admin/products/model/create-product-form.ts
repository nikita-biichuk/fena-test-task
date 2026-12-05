import { createProductRequestSchema, type ProductIconKey } from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';
import { inputToMinor } from '@/shared/lib/format';
import {
  NO_PRICE_MESSAGE,
  parseStock,
  PRICE_MESSAGE,
  STOCK_MESSAGE,
  type FieldName,
  type ProductFormValues,
} from './product-form';

/** A new product starts with no price, no category and no icon, and no stock. */
export const EMPTY_PRODUCT: ProductFormValues = {
  name: '',
  description: '',
  category: '',
  icon: '',
  gbp: '',
  eur: '',
  stock: '0',
  allowOversell: false,
};

/** Returns the create body as `request` (null when invalid) and `errors` by field. */
export function buildCreateRequest(values: ProductFormValues) {
  const errors: Partial<Record<FieldName, string>> = {};
  const gbp = inputToMinor(values.gbp);
  const eur = inputToMinor(values.eur);
  if (gbp === undefined) errors.gbp = PRICE_MESSAGE;
  if (eur === undefined) errors.eur = PRICE_MESSAGE;
  if (gbp === null && eur === null) errors.priceList = NO_PRICE_MESSAGE;
  const stock = parseStock(values.stock);
  if (stock === undefined) errors.inStock = STOCK_MESSAGE;

  const parsed = createProductRequestSchema.safeParse({
    name: values.name,
    shortDescription: values.description,
    category: values.category === '' ? null : values.category,
    icon: values.icon === '' ? null : (values.icon as ProductIconKey),
    priceList: { gbpMinor: gbp ?? null, eurMinor: eur ?? null },
    inStock: stock ?? 0,
    allowSellingWhenOutOfStock: values.allowOversell,
  });
  if (!parsed.success) {
    Object.assign(errors, firstIssueByField(parsed.error, ['name', 'shortDescription'] as const));
  }
  return {
    request: parsed.success && Object.keys(errors).length === 0 ? parsed.data : null,
    errors,
  };
}
