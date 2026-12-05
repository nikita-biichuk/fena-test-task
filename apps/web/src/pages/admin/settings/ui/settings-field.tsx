import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { boundsOf, type SettingField } from '../model/settings-form';

interface SettingsFieldProps {
  field: SettingField;
  label: string;
  help: string;
  unit: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

/** One number of the settings page: a labelled input with its bounds as help, and its error right under it. */
export function SettingsField({
  field,
  label,
  help,
  unit,
  value,
  error,
  onChange,
}: SettingsFieldProps) {
  const bounds = boundsOf(field);
  const id = `setting-${field.replace('.', '-')}`;
  return (
    <Field data-invalid={error ? true : undefined} className="max-w-xs">
      <FieldLabel htmlFor={id}>
        {label} <span className="font-normal text-muted-foreground">({unit})</span>
      </FieldLabel>
      <Input
        id={id}
        name={field}
        type="number"
        inputMode={bounds.integer ? 'numeric' : 'decimal'}
        min={bounds.min}
        max={bounds.max}
        step={bounds.integer ? 1 : 'any'}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldDescription id={`${id}-help`}>
        {help ? `${help} ` : ''}Between {bounds.min} and {bounds.max}
        {bounds.integer ? ', whole numbers' : ''}.
      </FieldDescription>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  );
}
