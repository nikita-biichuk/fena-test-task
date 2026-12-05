import { useState } from 'react';
import { PencilIcon } from 'lucide-react';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import type { AdminProduct } from '@fena-test-task/shared';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogActions } from '@/shared/ui/dialog-actions';
import { useUpdateProduct } from '../api/update-product-mutation';
import { productErrorMessage } from '../model/messages';
import {
  diffProduct,
  isDirty,
  valuesOf,
  type FieldName,
  type ProductFormValues,
} from '../model/product-form';
import { ProductFields } from './product-fields';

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

      <ProductFields
        values={values}
        errors={errors}
        onChange={set}
        stockHelp={
          <>
            This number replaces the current stock. {product.heldByPendingOrders} unit
            {product.heldByPendingOrders === 1 ? ' is' : 's are'} held by pending orders and already
            taken out of it (for information only); they come back if those orders expire.
          </>
        }
      />

      {update.isError ? <ErrorAlert>{productErrorMessage(update.error)}</ErrorAlert> : null}

      <DialogActions disabled={!isDirty(values, product)} pending={update.isPending}>
        Save product
      </DialogActions>
    </form>
  );
}
