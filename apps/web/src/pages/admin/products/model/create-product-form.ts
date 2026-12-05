import { createProductRequestSchema } from '@fena-test-task/shared';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';
import {
  categoryOf,
  iconOf,
  parsePrices,
  parseStock,
  STOCK_MESSAGE,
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
  const { gbp, eur, errors } = parsePrices(values);
  const stock = parseStock(values.stock);
  if (stock === undefined) errors.inStock = STOCK_MESSAGE;

  // Bad prices and stock already have their errors; stand ins let the schema still check the name
  // and the description.
  const parsed = createProductRequestSchema.safeParse({
    name: values.name,
    shortDescription: values.description,
    category: categoryOf(values),
    icon: iconOf(values),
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
