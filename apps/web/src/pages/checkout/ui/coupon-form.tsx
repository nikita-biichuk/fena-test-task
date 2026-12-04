import { useState, type FormEvent } from 'react';
import { Loader2Icon, TagIcon, XIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

interface CouponFormProps {
  /** The coupon that is applied now, if any. */
  applied: string | null;
  pending: boolean;
  /** A reason to show under the field: why the last coupon was refused. */
  error: string | null;
  onApply: (code: string) => void;
  onRemove: () => void;
}

/** The coupon field: apply one coupon, see exactly why it was refused, or remove the applied one. */
export function CouponForm({ applied, pending, error, onApply, onRemove }: CouponFormProps) {
  const [code, setCode] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim();
    if (trimmed) onApply(trimmed);
  }

  if (applied) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <TagIcon className="size-4" aria-hidden="true" />
          Coupon {applied} applied
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
          <XIcon aria-hidden="true" />
          Remove<span className="sr-only"> coupon {applied}</span>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <FieldGroup>
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="checkout-coupon">Coupon code</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="checkout-coupon"
              name="coupon"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'checkout-coupon-error' : undefined}
              className="h-10 text-base uppercase"
            />
            <Button
              type="submit"
              variant="outline"
              size="lg"
              className="h-10 px-4"
              disabled={pending || code.trim() === ''}
            >
              {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
              Apply
            </Button>
          </div>
          {error ? <FieldError id="checkout-coupon-error">{error}</FieldError> : null}
        </Field>
      </FieldGroup>
    </form>
  );
}
