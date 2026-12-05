import { DatePicker } from './date-picker';
import { Input } from './input';

/** A day picked without a time ends at the end of that day. */
const DEFAULT_TIME = '23:59';

interface DateTimeFieldProps {
  id: string;
  /** `YYYY-MM-DDTHH:mm`, or an empty string for no date. */
  value: string;
  onChange: (value: string) => void;
  timeLabel: string;
  invalid?: boolean;
}

/** A date picker and a time input that read and write `YYYY-MM-DDTHH:mm`. */
export function DateTimeField({ id, value, onChange, timeLabel, invalid }: DateTimeFieldProps) {
  const [day = '', time = ''] = value.split('T');

  return (
    <div className="flex flex-col gap-2">
      <DatePicker
        id={id}
        value={day || undefined}
        placeholder="No expiry"
        onChange={(next) => onChange(next ? `${next}T${time || DEFAULT_TIME}` : '')}
      />
      <Input
        type="time"
        aria-label={timeLabel}
        aria-invalid={invalid ? true : undefined}
        disabled={!day}
        value={time}

        onChange={(event) => onChange(`${day}T${event.target.value || DEFAULT_TIME}`)}
      />
    </div>
  );
}
