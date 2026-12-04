import { useState } from 'react';
import { Loader2Icon, PlusIcon, TriangleAlertIcon } from 'lucide-react';
import { PRODUCT_CATEGORIES, createCouponRequestSchema } from '@fena-test-task/shared';
import { isApiError } from '@/shared/api';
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
import { useCreateCoupon } from '../api/admin-coupons-api';
import { couponErrorMessage } from '../model/messages';

type FieldName = 'code' | 'discountPercentage' | 'maxRedemptions' | 'expiresAt';

/** Create a coupon: a code, the percentage, and optionally a category, an expiry and a limit on redemptions. */
export function CreateCouponDialog() {
  const [open, setOpen] = useState(false);
  const create = useCreateCoupon();

  function change(next: boolean) {
    setOpen(next);
    if (!next) create.reset();
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button type="button">
          <PlusIcon aria-hidden="true" />
          New coupon
        </Button>
      </DialogTrigger>
      <DialogContent>
        {/* Mounted only while open, so it starts empty each time. */}
        <CreateCouponForm create={create} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateCouponForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateCoupon>;
  onDone: () => void;
}) {
  const [code, setCode] = useState('');
  const [percent, setPercent] = useState('10');
  const [category, setCategory] = useState('');
  const [expires, setExpires] = useState('');
  const [limit, setLimit] = useState('');
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const expiry = expires === '' ? null : new Date(expires);
    const parsed = createCouponRequestSchema.safeParse({
      code,
      discountPercentage: percent.trim() === '' ? Number.NaN : Number(percent),
      category: category === '' ? null : category,
      expiresAt: expiry && !Number.isNaN(expiry.getTime()) ? expiry.toISOString() : null,
      maxRedemptions: limit.trim() === '' ? null : Number(limit),
    });
    if (!parsed.success) {
      const found: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          key === 'code' ||
          key === 'discountPercentage' ||
          key === 'maxRedemptions' ||
          key === 'expiresAt'
        ) {
          found[key] ??= issue.message;
        }
      }
      setErrors(found);
      return;
    }
    setErrors({});
    create.mutate(parsed.data, { onSuccess: onDone });
  }

  const codeTaken = isApiError(create.error, 'COUPON_CODE_TAKEN');

  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>New coupon</DialogTitle>
        <DialogDescription>
          A coupon gives a percentage off before VAT. Only customers you assign it to can use it.
        </DialogDescription>
      </DialogHeader>

      <Field data-invalid={errors.code || codeTaken ? true : undefined}>
        <FieldLabel htmlFor="coupon-code">Code</FieldLabel>
        <Input
          id="coupon-code"
          value={code}
          maxLength={40}
          autoCapitalize="characters"
          autoComplete="off"
          aria-invalid={errors.code || codeTaken ? true : undefined}
          onChange={(event) => setCode(event.target.value)}
        />
        <FieldDescription>3 to 40 letters, digits, - or _. Saved in upper case.</FieldDescription>
        {errors.code ? <FieldError>{errors.code}</FieldError> : null}
        {codeTaken ? <FieldError>{couponErrorMessage(create.error)}</FieldError> : null}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={errors.discountPercentage ? true : undefined}>
          <FieldLabel htmlFor="coupon-percent">Discount (%)</FieldLabel>
          <Input
            id="coupon-percent"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            step={1}
            value={percent}
            aria-invalid={errors.discountPercentage ? true : undefined}
            onChange={(event) => setPercent(event.target.value)}
          />
          {errors.discountPercentage ? <FieldError>{errors.discountPercentage}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="coupon-category">Applies to</FieldLabel>
          <NativeSelect
            id="coupon-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All items</option>
            {PRODUCT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value === 'furniture' ? 'Furniture only' : 'Electronics only'}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field data-invalid={errors.expiresAt ? true : undefined}>
          <FieldLabel htmlFor="coupon-expires">Expires (optional)</FieldLabel>
          <Input
            id="coupon-expires"
            type="datetime-local"
            value={expires}
            aria-invalid={errors.expiresAt ? true : undefined}
            onChange={(event) => setExpires(event.target.value)}
          />
          {errors.expiresAt ? <FieldError>{errors.expiresAt}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.maxRedemptions ? true : undefined}>
          <FieldLabel htmlFor="coupon-limit">Most uses (optional)</FieldLabel>
          <Input
            id="coupon-limit"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={limit}
            placeholder="Unlimited"
            aria-invalid={errors.maxRedemptions ? true : undefined}
            onChange={(event) => setLimit(event.target.value)}
          />
          {errors.maxRedemptions ? <FieldError>{errors.maxRedemptions}</FieldError> : null}
        </Field>
      </div>

      {create.isError && !codeTaken ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{couponErrorMessage(create.error)}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Create coupon
        </Button>
      </DialogFooter>
    </form>
  );
}
