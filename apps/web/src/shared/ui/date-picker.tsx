import { useId, useState } from 'react';
import { CalendarIcon } from 'lucide-react';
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

const shown = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface DatePickerProps {
  id?: string;
  /** `YYYY-MM-DD`, the same text a native date input gave. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Days before this `YYYY-MM-DD` cannot be picked. */
  min?: string;
  /** Days after this `YYYY-MM-DD` cannot be picked. */
  max?: string;
  placeholder?: string;
  className?: string;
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
          aria-describedby={valueId}
          className={cn(
            'w-full justify-between font-normal',
            !selected && 'text-muted-foreground',
            className,
          )}
        >
          <span id={valueId}>{selected ? shown.format(selected) : placeholder}</span>
          <CalendarIcon aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? after ?? before}
          disabled={disabled}
          onSelect={(day) => {
            onChange(day ? textOf(day) : undefined);
            setOpen(false);
          }}
        />
        {selected ? (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
            >
              Clear date
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
