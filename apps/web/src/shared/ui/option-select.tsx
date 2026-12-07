import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

/** Radix refuses an empty item value, so the "none chosen" row travels under this one. */
const EMPTY = '__empty__';

interface SelectOption {
  value: string;
  label: string;
}

interface OptionSelectProps extends Pick<
  ComponentProps<typeof SelectTrigger>,
  'id' | 'className' | 'aria-describedby' | 'size'
> {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  /** Adds a first row for no choice; picking it gives an empty string. */
  emptyLabel?: string;
  disabled?: boolean;
}

/** A shadcn Select over a plain option list, where the empty string means "no choice". */
export function OptionSelect({
  value,
  onChange,
  options,
  emptyLabel,
  disabled,
  className,
  ...trigger
}: OptionSelectProps) {
  return (
    <Select
      value={value === '' && emptyLabel ? EMPTY : value}
      onValueChange={(next) => onChange(next === EMPTY ? '' : next)}
      disabled={disabled}
    >
      <SelectTrigger className={cn('w-full', className)} {...trigger}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {emptyLabel ? <SelectItem value={EMPTY}>{emptyLabel}</SelectItem> : null}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
