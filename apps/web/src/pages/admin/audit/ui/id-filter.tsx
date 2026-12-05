import { FilterField } from '@/widgets/admin-layout';
import { Input } from '@/shared/ui/input';

interface IdFilterProps {
  label: string;
  placeholder: string;
  /** The ID now in the URL. */
  value: string | undefined;
  onCommit: (value: string | undefined) => void;
}

/** A filter for a full ID: it is applied when the box loses focus or Enter is pressed. */
export function IdFilter({ label, placeholder, value, onCommit }: IdFilterProps) {
  return (
    <FilterField label={label}>
      {(id) => (
        <Input
          id={id}
          key={value ?? ''}
          defaultValue={value ?? ''}
          placeholder={placeholder}
          onBlur={(event) =>
            event.target.value.trim() !== (value ?? '') &&
            onCommit(event.target.value.trim() || undefined)
          }
          onKeyDown={(event) =>
            event.key === 'Enter' && onCommit(event.currentTarget.value.trim() || undefined)
          }
        />
      )}
    </FilterField>
  );
}
