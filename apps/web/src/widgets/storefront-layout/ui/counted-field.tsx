import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { charactersLeft } from '../model/ticket-form';

interface CountedFieldProps {
  /** The control's id; the count and the error hang off it as `<id>-count` and `<id>-error`. */
  id: string;
  label: string;
  value: string;
  max: number;
  error?: string | undefined;
  onChange: (value: string) => void;
  /** A textarea instead of a single line input. */
  multiline?: boolean;
}

function CharacterCount({ id, length, max }: { id: string; length: number; max: number }) {
  const left = charactersLeft(length, max);
  return (
    <FieldDescription id={id} aria-live="polite">
      {left === null
        ? `At most ${max} characters.`
        : `${left} ${left === 1 ? 'character' : 'characters'} left.`}
    </FieldDescription>
  );
}

/** A required text field with a live character count and its error, described to screen readers. */
export function CountedField({
  id,
  label,
  value,
  max,
  error,
  onChange,
  multiline = false,
}: CountedFieldProps) {
  const controlProps = {
    id,
    required: true,
    maxLength: max,
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-count ${id}-error` : `${id}-count`,
  };
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea
          {...controlProps}
          rows={5}
          onChange={(event) => onChange(event.target.value)}
          className="max-h-60"
        />
      ) : (
        <Input {...controlProps} onChange={(event) => onChange(event.target.value)} />
      )}
      <CharacterCount id={`${id}-count`} length={value.length} max={max} />
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  );
}
