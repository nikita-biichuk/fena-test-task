import { EMAIL_MAX_LENGTH } from '@fena-test-task/shared';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import type { TEXT_FIELD } from '../model/settings-form';

interface SettingsTextFieldProps {
  field: typeof TEXT_FIELD;
  label: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

/** The support address: one email input, checked by the same schema the server uses. */
export function SettingsTextField({
  field,
  label,
  value,
  error,
  onChange,
}: SettingsTextFieldProps) {
  const id = `setting-${field}`;
  return (
    <Field data-invalid={error ? true : undefined} className="max-w-md">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={field}
        type="email"
        inputMode="email"
        autoComplete="off"
        spellCheck={false}
        maxLength={EMAIL_MAX_LENGTH}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription id={`${id}-help`}>
        People write to it from the "Email" links and the footer, and replies to any email we send
        come here.
      </FieldDescription>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  );
}
