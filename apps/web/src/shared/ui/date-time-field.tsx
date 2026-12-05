import { DatePicker } from './date-picker';
import { Input } from './input';

/** The time a day gets when it is picked without one: 23:59, the last minute of that day. */
const DEFAULT_TIME = '23:59';

interface DateTimeFieldProps {
  id: string;
  /** `YYYY-MM-DDTHH:mm`, or an empty string for no date. */
  value: string;
  onChange: (value: string) => void;
  timeLabel: string;
  /** Shown on the date button while no day is chosen. */
  placeholder?: string;
  invalid?: boolean;
  /** ID of the error text, read after the label of both controls. */
  errorId?: string;
}

/** A date picker and a time input that read and write `YYYY-MM-DDTHH:mm`. */
export function DateTimeField({
  id,
  value,
  onChange,
  timeLabel,
  placeholder,
  invalid,
  errorId,
}: DateTimeFieldProps) {
  const [day = '', time = ''] = value.split('T');

  return (
    <div className="flex flex-col gap-2">
      <DatePicker
        id={id}
        value={day || undefined}
        placeholder={placeholder}
        invalid={Boolean(invalid)}
        describedBy={errorId}
        onChange={(next) => onChange(next ? `${next}T${time || DEFAULT_TIME}` : '')}
      />
      <Input
        type="time"
        aria-label={timeLabel}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={errorId}
        disabled={!day}
        value={time}
        onChange={(event) => onChange(`${day}T${event.target.value}`)}
        onBlur={() => {
          if (day && !time) onChange(`${day}T${DEFAULT_TIME}`);
        }}
      />
    </div>
  );
}
