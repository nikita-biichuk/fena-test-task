import { useState } from 'react';
import { Loader2Icon, PencilIcon, TriangleAlertIcon } from 'lucide-react';
import {
  MAX_PRODUCT_STOCK,
  PRODUCT_CATEGORIES,
  updateProductRequestSchema,
  type AdminProduct,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { NativeSelect } from '@/shared/ui/native-select';
import { Textarea } from '@/shared/ui/textarea';
import { useUpdateProduct } from '../api/admin-products-api';
import { inputToMinor, minorToInput } from '../lib/price-input';
import { productErrorMessage } from '../model/messages';

type FieldName = 'name' | 'shortDescription' | 'gbp' | 'eur' | 'inStock' | 'priceList';

/** Edit a product: its details, its prices in each currency, and its stock as an absolute number. */
export function EditProductDialog({ product }: { product: AdminProduct }) {
  const [open, setOpen] = useState(false);
  const update = useUpdateProduct(product.id);

  function change(next: boolean) {
    setOpen(next);
    if (!next) update.reset();
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`Edit ${product.name}`}>
          <PencilIcon aria-hidden="true" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        {/* Mounted only while open, so it starts from the product's current values each time. */}
        <EditProductForm product={product} update={update} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditProductForm({
  product,
  update,
  onDone,
}: {
  product: AdminProduct;
  update: ReturnType<typeof useUpdateProduct>;
  onDone: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.shortDescription);
  const [category, setCategory] = useState<string>(product.category ?? '');
  const [gbp, setGbp] = useState(minorToInput(product.priceList.gbpMinor));
  const [eur, setEur] = useState(minorToInput(product.priceList.eurMinor));
  const [stock, setStock] = useState(String(product.inStock));
  const [allowOversell, setAllowOversell] = useState(product.allowSellingWhenOutOfStock);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Partial<Record<FieldName, string>> = {};
    const changes: UpdateProductRequest = {};

    if (name.trim() !== product.name) changes.name = name;
    if (description.trim() !== product.shortDescription) changes.shortDescription = description;
    const nextCategory = category === '' ? null : (category as (typeof PRODUCT_CATEGORIES)[number]);
    if (nextCategory !== product.category) changes.category = nextCategory;

    const priceChanges: NonNullable<UpdateProductRequest['priceList']> = {};
    const gbpMinor = inputToMinor(gbp);
    const eurMinor = inputToMinor(eur);
    if (gbpMinor === undefined) found.gbp = 'Enter a price such as 12.50, or leave it empty.';
    else if (gbpMinor !== (product.priceList.gbpMinor ?? null)) priceChanges.gbpMinor = gbpMinor;
    if (eurMinor === undefined) found.eur = 'Enter a price such as 12.50, or leave it empty.';
    else if (eurMinor !== (product.priceList.eurMinor ?? null)) priceChanges.eurMinor = eurMinor;
    if (Object.keys(priceChanges).length > 0) changes.priceList = priceChanges;
    if (gbpMinor === null && eurMinor === null) {
      found.priceList = 'A product needs a price in at least one currency.';
    }

    // An untouched stock (negative for a product sold past zero) is left out and not validated.
    if (stock !== String(product.inStock)) {
      const stockNumber = stock.trim() === '' ? Number.NaN : Number(stock);
      if (!Number.isInteger(stockNumber) || stockNumber < 0 || stockNumber > MAX_PRODUCT_STOCK) {
        found.inStock = `Enter a whole number from 0 to ${MAX_PRODUCT_STOCK.toLocaleString('en-GB')}.`;
      } else {
        changes.inStock = stockNumber;
      }
    }
    if (allowOversell !== product.allowSellingWhenOutOfStock) {
      changes.allowSellingWhenOutOfStock = allowOversell;
    }

    const parsed = updateProductRequestSchema.safeParse(changes);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'name') found.name ??= issue.message;
        if (key === 'shortDescription') found.shortDescription ??= issue.message;
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0 || !parsed.success) return;
    update.mutate(parsed.data, { onSuccess: onDone });
  }

  const dirty =
    name.trim() !== product.name ||
    description.trim() !== product.shortDescription ||
    (category === '' ? null : category) !== product.category ||
    gbp !== minorToInput(product.priceList.gbpMinor) ||
    eur !== minorToInput(product.priceList.eurMinor) ||
    stock !== String(product.inStock) ||
    allowOversell !== product.allowSellingWhenOutOfStock;

  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Edit {product.name}</DialogTitle>
        <DialogDescription>
          Every change is audited with its before and after values.
        </DialogDescription>
      </DialogHeader>

      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="product-name">Name</FieldLabel>
        <Input
          id="product-name"
          value={name}
          maxLength={120}
          aria-invalid={errors.name ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </Field>
      <Field data-invalid={errors.shortDescription ? true : undefined}>
        <FieldLabel htmlFor="product-description">Description</FieldLabel>
        <Textarea
          id="product-description"
          value={description}
          maxLength={500}
          aria-invalid={errors.shortDescription ? true : undefined}
          onChange={(event) => setDescription(event.target.value)}
        />
        {errors.shortDescription ? <FieldError>{errors.shortDescription}</FieldError> : null}
      </Field>
      <Field>
        <FieldLabel htmlFor="product-category">Category</FieldLabel>
        <NativeSelect
          id="product-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">No category</option>
          {PRODUCT_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {value === 'furniture' ? 'Furniture' : 'Electronics'}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-medium">Prices, excluding VAT</legend>
        <Field data-invalid={errors.gbp ? true : undefined}>
          <FieldLabel htmlFor="product-price-gbp">Price in GBP (£)</FieldLabel>
          <Input
            id="product-price-gbp"
            inputMode="decimal"
            value={gbp}
            placeholder="Not sold in GBP"
            aria-invalid={errors.gbp ? true : undefined}
            onChange={(event) => setGbp(event.target.value)}
          />
          {errors.gbp ? <FieldError>{errors.gbp}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.eur ? true : undefined}>
          <FieldLabel htmlFor="product-price-eur">Price in EUR (€)</FieldLabel>
          <Input
            id="product-price-eur"
            inputMode="decimal"
            value={eur}
            placeholder="Not sold in EUR"
            aria-invalid={errors.eur ? true : undefined}
            onChange={(event) => setEur(event.target.value)}
          />
          {errors.eur ? <FieldError>{errors.eur}</FieldError> : null}
        </Field>
        <FieldDescription className="sm:col-span-2">
          Leave a price empty to stop selling the product in that currency.
        </FieldDescription>
        {errors.priceList ? (
          <FieldError className="sm:col-span-2">{errors.priceList}</FieldError>
        ) : null}
      </fieldset>

      <Field data-invalid={errors.inStock ? true : undefined}>
        <FieldLabel htmlFor="product-stock">Stock available now</FieldLabel>
        <Input
          id="product-stock"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_PRODUCT_STOCK}
          step={1}
          value={stock}
          aria-invalid={errors.inStock ? true : undefined}
          aria-describedby="product-stock-help"
          onChange={(event) => setStock(event.target.value)}
        />
        <FieldDescription id="product-stock-help">
          This number replaces the current stock. {product.heldByPendingOrders} unit
          {product.heldByPendingOrders === 1 ? ' is' : 's are'} held by pending orders and already
          taken out of it (for information only); they come back if those orders expire.
        </FieldDescription>
        {errors.inStock ? <FieldError>{errors.inStock}</FieldError> : null}
      </Field>
      <div className="flex items-start gap-2">
        <Checkbox
          id="product-oversell"
          className="mt-0.5"
          checked={allowOversell}
          onChange={(event) => setAllowOversell(event.target.checked)}
        />
        <Label htmlFor="product-oversell" className="flex flex-col items-start gap-0.5 font-normal">
          <span className="font-medium">Allow selling when out of stock</span>
          <span className="text-sm text-muted-foreground">Stock may then go below zero.</span>
        </Label>
      </div>

      {update.isError ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{productErrorMessage(update.error)}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!dirty || update.isPending}>
          {update.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Save product
        </Button>
      </DialogFooter>
    </form>
  );
}
