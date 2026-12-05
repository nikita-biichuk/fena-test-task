import { useState } from 'react';
import { PencilIcon } from 'lucide-react';
import { PRODUCT_CATEGORY_LABELS } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { MAX_PRODUCT_STOCK, PRODUCT_CATEGORIES, type AdminProduct } from '@fena-test-task/shared';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogActions } from '@/shared/ui/dialog-actions';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { NativeSelect } from '@/shared/ui/native-select';
import { Textarea } from '@/shared/ui/textarea';
import { useUpdateProduct } from '../api/update-product-mutation';
import { productErrorMessage } from '../model/messages';
import {
  diffProduct,
  isDirty,
  valuesOf,
  type FieldName,
  type ProductFormValues,
} from '../model/product-form';
import { PriceFields } from './price-fields';

/** Edit a product: its details, its prices in each currency, and its stock as an absolute number. */
export function EditProductDialog({ product }: { product: AdminProduct }) {
  const update = useUpdateProduct(product.id);
  const dialog = useMutationDialog(update);

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`Edit ${product.name}`}>
          <PencilIcon aria-hidden="true" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        {/* Mounted only while open, so it starts from the product's current values each time. */}
        <EditProductForm product={product} update={update} onDone={dialog.close} />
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
  const [values, setValues] = useState(() => valuesOf(product));
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { request, errors: found } = diffProduct(values, product);
    setErrors(found);
    if (request) update.mutate(request, { onSuccess: onDone });
  }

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
          value={values.name}
          maxLength={120}
          aria-invalid={errors.name ? true : undefined}
          onChange={(event) => set('name', event.target.value)}
        />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </Field>
      <Field data-invalid={errors.shortDescription ? true : undefined}>
        <FieldLabel htmlFor="product-description">Description</FieldLabel>
        <Textarea
          id="product-description"
          value={values.description}
          maxLength={500}
          aria-invalid={errors.shortDescription ? true : undefined}
          onChange={(event) => set('description', event.target.value)}
        />
        {errors.shortDescription ? <FieldError>{errors.shortDescription}</FieldError> : null}
      </Field>
      <Field>
        <FieldLabel htmlFor="product-category">Category</FieldLabel>
        <NativeSelect
          id="product-category"
          value={values.category}
          onChange={(event) => set('category', event.target.value)}
        >
          <option value="">No category</option>
          {PRODUCT_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {PRODUCT_CATEGORY_LABELS[value]}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <PriceFields
        gbp={values.gbp}
        eur={values.eur}
        errors={errors}
        onGbp={(value) => set('gbp', value)}
        onEur={(value) => set('eur', value)}
      />

      <Field data-invalid={errors.inStock ? true : undefined}>
        <FieldLabel htmlFor="product-stock">Stock available now</FieldLabel>
        <Input
          id="product-stock"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_PRODUCT_STOCK}
          step={1}
          value={values.stock}
          aria-invalid={errors.inStock ? true : undefined}
          aria-describedby="product-stock-help"
          onChange={(event) => set('stock', event.target.value)}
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
          checked={values.allowOversell}
          onChange={(event) => set('allowOversell', event.target.checked)}
        />
        <Label htmlFor="product-oversell" className="flex flex-col items-start gap-0.5 font-normal">
          <span className="font-medium">Allow selling when out of stock</span>
          <span className="text-sm text-muted-foreground">Stock may then go below zero.</span>
        </Label>
      </div>

      {update.isError ? <ErrorAlert>{productErrorMessage(update.error)}</ErrorAlert> : null}

      <DialogActions disabled={!isDirty(values, product)} pending={update.isPending}>
        Save product
      </DialogActions>
    </form>
  );
}
