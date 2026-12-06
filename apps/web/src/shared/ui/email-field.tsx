import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

interface EmailFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  hint: string;
  error?: ReactNode;
  autoFocus?: boolean;
}

export function EmailField({ id, value, onChange, hint, error, autoFocus }: EmailFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>Email address</FieldLabel>
      <Input
        id={id}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoFocus={autoFocus}
        required
        placeholder="name@example.com"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className="h-10 text-base"
      />
      <FieldDescription id={hintId}>{hint}</FieldDescription>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}
