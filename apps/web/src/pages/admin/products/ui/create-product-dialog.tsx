import { useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { isApiError } from '@/shared/api';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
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
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useCreateProduct } from '../api/create-product-mutation';
import { buildCreateRequest, EMPTY_PRODUCT } from '../model/create-product-form';
import { productErrorMessage } from '../model/messages';
import type { FieldName, ProductFormValues } from '../model/product-form';
import { ProductFields } from './product-fields';

export function CreateProductDialog() {
  const create = useCreateProduct();
  const dialog = useMutationDialog(create);

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button">
          <PlusIcon aria-hidden="true" />
          New product
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        {/* Mounted only while open, so it starts empty each time. */}
        <CreateProductForm create={create} onDone={dialog.close} />
      </DialogContent>
    </Dialog>
  );
}

function CreateProductForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateProduct>;
  onDone: () => void;
}) {
  const [values, setValues] = useState(EMPTY_PRODUCT);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const nameTaken = isApiError(create.error, 'PRODUCT_NAME_TAKEN');
  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    // The server's answer was about the old name, so it must not stay on the new one.
    if (key === 'name' && nameTaken) create.reset();
    setValues((current) => ({ ...current, [key]: value }));
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { request, errors: found } = buildCreateRequest(values);
    setErrors(found);
    if (request) create.mutate(request, { onSuccess: onDone });
  }

  const shown = nameTaken ? { ...errors, name: productErrorMessage(create.error) } : errors;

  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>New product</DialogTitle>
        <DialogDescription>
          The product shows in the shop as soon as it is created. Prices exclude VAT, and at least
          one is needed.
        </DialogDescription>
      </DialogHeader>

      <ProductFields
        values={values}
        errors={shown}
        onChange={set}
        stockHelp="The number of units that can be sold now."
      />

      {create.isError && !nameTaken ? (
        <ErrorAlert>{productErrorMessage(create.error)}</ErrorAlert>
      ) : null}

      <DialogActions pending={create.isPending}>Create product</DialogActions>
    </form>
  );
}
