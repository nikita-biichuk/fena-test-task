import { useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { PRODUCT_CATEGORIES, createCouponRequestSchema } from '@fena-test-task/shared';
import { PRODUCT_CATEGORY_LABELS } from '@/shared/config';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { firstIssueByField } from '@/shared/lib/first-issue-by-field';
import { isApiError } from '@/shared/api';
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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { DateTimeField } from '@/shared/ui/date-time-field';
import { Input } from '@/shared/ui/input';
import { OptionSelect } from '@/shared/ui/option-select';
import { useCreateCoupon } from '../api/create-coupon-mutation';
import { couponErrorMessage } from '../model/messages';

const CATEGORY_OPTIONS = PRODUCT_CATEGORIES.map((value) => ({
  value,
  label: `${PRODUCT_CATEGORY_LABELS[value]} only`,
}));

type FieldName = 'code' | 'discountPercentage' | 'maxRedemptions' | 'expiresAt';

export function CreateCouponDialog() {
  const create = useCreateCoupon();
  const dialog = useMutationDialog(create);

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button">
          <PlusIcon aria-hidden="true" />
          New coupon
        </Button>
      </DialogTrigger>
      <DialogContent>
        {/* Mounted only while open, so it starts empty each time. */}
        <CreateCouponForm create={create} onDone={dialog.close} />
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
    if (expiry && Number.isNaN(expiry.getTime())) {
      setErrors({ expiresAt: 'Choose a day and a time.' });
      return;
    }
    const parsed = createCouponRequestSchema.safeParse({
      code,
      discountPercentage: percent.trim() === '' ? Number.NaN : Number(percent),
      category: category === '' ? null : category,
      expiresAt: expiry ? expiry.toISOString() : null,
      maxRedemptions: limit.trim() === '' ? null : Number(limit),
    });
    if (!parsed.success) {
      setErrors(
        firstIssueByField(parsed.error, [
          'code',
          'discountPercentage',
          'maxRedemptions',
          'expiresAt',
        ] as const),
      );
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
          <OptionSelect
            id="coupon-category"
            value={category}
            emptyLabel="All items"
            options={CATEGORY_OPTIONS}
            onChange={setCategory}
          />
        </Field>
        <Field data-invalid={errors.expiresAt ? true : undefined}>
          <FieldLabel htmlFor="coupon-expires">Expires (optional)</FieldLabel>
          <DateTimeField
            id="coupon-expires"
            value={expires}
            timeLabel="Expiry time"
            placeholder="No expiry"
            invalid={Boolean(errors.expiresAt)}
            errorId="coupon-expires-error"
            onChange={setExpires}
          />
          {errors.expiresAt ? (
            <FieldError id="coupon-expires-error">{errors.expiresAt}</FieldError>
          ) : null}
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
        <ErrorAlert>{couponErrorMessage(create.error)}</ErrorAlert>
      ) : null}

      <DialogActions pending={create.isPending}>Create coupon</DialogActions>
    </form>
  );
}
