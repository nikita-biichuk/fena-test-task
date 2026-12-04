import { useState } from 'react';
import { Loader2Icon, LockIcon, PencilIcon, TriangleAlertIcon } from 'lucide-react';
import {
  COUNTRIES,
  CURRENCIES,
  updateCustomerRequestSchema,
  type AdminCustomer,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { COUNTRY_LABELS, CURRENCY_LABELS } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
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
import { NativeSelect } from '@/shared/ui/native-select';
import { useUpdateCustomer } from '../api/admin-customers-api';
import { customerErrorMessage } from '../model/messages';

/**
 * Edit a customer's name, email, delivery country and currency. While the customer has a pending
 * order the country and currency are locked (and the server refuses them), and the dialog says why.
 */
export function EditCustomerDialog({ customer }: { customer: AdminCustomer }) {
  const [open, setOpen] = useState(false);
  const update = useUpdateCustomer(customer.id);

  function change(next: boolean) {
    setOpen(next);
    if (!next) update.reset();
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`Edit ${customer.name}`}>
          <PencilIcon aria-hidden="true" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        {/* Mounted only while open, so it starts from the customer's current values each time. */}
        <EditCustomerForm customer={customer} update={update} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditCustomerForm({
  customer,
  update,
  onDone,
}: {
  customer: AdminCustomer;
  update: ReturnType<typeof useUpdateCustomer>;
  onDone: () => void;
}) {
  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email);
  const [country, setCountry] = useState(customer.deliveryCountry);
  const [currency, setCurrency] = useState(customer.orderCurrency);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'email', string>>>({});
  const locked = customer.hasPendingOrder;

  const changes: UpdateCustomerRequest = {};
  if (name.trim() !== customer.name) changes.name = name;
  if (email.trim().toLowerCase() !== customer.email) changes.email = email;
  if (country !== customer.deliveryCountry) changes.deliveryCountry = country;
  if (currency !== customer.orderCurrency) changes.orderCurrency = currency;
  const dirty = Object.keys(changes).length > 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = updateCustomerRequestSchema.safeParse(changes);
    if (!parsed.success) {
      const errors: Partial<Record<'name' | 'email', string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'name' || field === 'email') errors[field] ??= issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    update.mutate(parsed.data, { onSuccess: onDone });
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>Edit {customer.name}</DialogTitle>
        <DialogDescription>
          Every change is audited with its before and after values.
        </DialogDescription>
      </DialogHeader>

      <Field data-invalid={fieldErrors.name ? true : undefined}>
        <FieldLabel htmlFor="customer-name">Name</FieldLabel>
        <Input
          id="customer-name"
          value={name}
          maxLength={120}
          aria-invalid={fieldErrors.name ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {fieldErrors.name ? <FieldError>{fieldErrors.name}</FieldError> : null}
      </Field>
      <Field data-invalid={fieldErrors.email ? true : undefined}>
        <FieldLabel htmlFor="customer-email">Email</FieldLabel>
        <Input
          id="customer-email"
          type="email"
          value={email}
          maxLength={254}
          aria-invalid={fieldErrors.email ? true : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        {fieldErrors.email ? <FieldError>{fieldErrors.email}</FieldError> : null}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="customer-country">Delivery country</FieldLabel>
          <NativeSelect
            id="customer-country"
            value={country}
            disabled={locked}
            aria-describedby={locked ? 'customer-lock-note' : undefined}
            onChange={(event) => setCountry(event.target.value as typeof country)}
          >
            {COUNTRIES.map((value) => (
              <option key={value} value={value}>
                {COUNTRY_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="customer-currency">Currency</FieldLabel>
          <NativeSelect
            id="customer-currency"
            value={currency}
            disabled={locked}
            aria-describedby={locked ? 'customer-lock-note' : undefined}
            onChange={(event) => setCurrency(event.target.value as typeof currency)}
          >
            {CURRENCIES.map((value) => (
              <option key={value} value={value}>
                {CURRENCY_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {locked ? (
        <FieldDescription id="customer-lock-note" className="flex items-start gap-1.5">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Country and currency are locked while this customer has a pending order. They unlock when
          it is paid or expires.
        </FieldDescription>
      ) : null}

      {update.isError ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{customerErrorMessage(update.error)}</AlertDescription>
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
          Save customer
        </Button>
      </DialogFooter>
    </form>
  );
}
