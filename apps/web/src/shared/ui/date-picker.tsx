import { useId, useState } from 'react';
import { CalendarIcon, ChevronsLeftIcon, ChevronsRightIcon } from 'lucide-react';
import type { Matcher } from 'react-day-picker';
import { cn } from '@/shared/lib/utils';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;

/** A `YYYY-MM-DD` text as a calendar day in the local zone, so no zone shifts the day. */
function dayOf(text: string | undefined): Date | undefined {
  const match = text ? ISO_DAY.exec(text) : null;
  if (!match) return undefined;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

const pad = (value: number) => String(value).padStart(2, '0');

/** The `YYYY-MM-DD` text of a calendar day, read in the same local zone it was built in. */
function textOf(day: Date): string {
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const SHOWN: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

interface DatePickerProps {
  id?: string;
  /** `YYYY-MM-DD`. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Days before this `YYYY-MM-DD` cannot be picked. */
  min?: string;
  /** Days after this `YYYY-MM-DD` cannot be picked. */
  max?: string;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
  /** ID of an error or hint to read after the chosen day. */
  describedBy?: string | undefined;
}

interface DayPanelProps {
  selected: Date | undefined;
  initialMonth: Date | undefined;
  disabled: Matcher[];
  onPick: (day: Date) => void;
  onClear: () => void;
}

/** The calendar with a step of a year each way, so a day years back is not one click per month. */
function DayPanel({ selected, initialMonth, disabled, onPick, onClear }: DayPanelProps) {
  const [month, setMonth] = useState(initialMonth ?? new Date());
  const stepYear = (years: number) =>
    setMonth(new Date(month.getFullYear() + years, month.getMonth(), 1));

  return (
    <>
      <Calendar
        mode="single"
        required
        autoFocus
        selected={selected}
        month={month}
        onMonthChange={setMonth}
        disabled={disabled}
        onSelect={onPick}
      />
      <div className="flex items-center gap-1 border-t p-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Previous year"
          onClick={() => stepYear(-1)}
        >
          <ChevronsLeftIcon aria-hidden="true" />
        </Button>
        {selected ? (
          <Button type="button" variant="ghost" size="sm" className="flex-1" onClick={onClear}>
            Clear date
          </Button>
        ) : (
          <span className="flex-1" />
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Next year"
          onClick={() => stepYear(1)}
        >
          <ChevronsRightIcon aria-hidden="true" />
        </Button>
      </div>
    </>
  );
}

/** A Popover with a Calendar that reads and writes `YYYY-MM-DD` text. */
export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = 'Pick a date',
  className,
  invalid,
  describedBy,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const valueId = useId();
  const selected = dayOf(value);
  const before = dayOf(min);
  const after = dayOf(max);
  const disabled = [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy ? `${valueId} ${describedBy}` : valueId}
          className={cn(
            'w-full justify-between border-input font-normal',
            !selected && 'text-muted-foreground',
            className,
          )}
        >
          <span id={valueId}>
            {selected ? selected.toLocaleDateString('en-GB', SHOWN) : placeholder}
          </span>
          <CalendarIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <DayPanel
          selected={selected}
          initialMonth={selected ?? after ?? before}
          disabled={disabled}
          onPick={(day) => {
            onChange(textOf(day));
            setOpen(false);
          }}
          onClear={() => {
            onChange(undefined);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
