import { useId, useState, type ReactNode } from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

interface ListFiltersProps {
  /** Names the group of filters for assistive tech, such as "Filter orders". */
  label: string;
  children: ReactNode;
  /** Shown as a button when any filter is set. */
  onClear?: () => void;
  hasFilters?: boolean;
}

/** The filters of a list, in one row that wraps on a phone. Each child is a `FilterField`. */
export function ListFilters({ label, children, onClear, hasFilters }: ListFiltersProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-end gap-x-3 gap-y-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10"
    >
      {children}
      {hasFilters && onClear ? (
        <Button type="button" variant="ghost" size="sm" className="mb-0.5" onClick={onClear}>
          <XIcon aria-hidden="true" />
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  /** Receives the ID to put on the control, so the label is tied to it. */
  children: (id: string) => ReactNode;
  className?: string;
}

/** One labelled filter control. */
export function FilterField({ label, children, className }: FilterFieldProps) {
  const id = useId();
  return (
    <div className={`flex min-w-36 flex-1 flex-col gap-1 sm:flex-none ${className ?? ''}`}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

interface SearchFieldProps {
  label: string;
  placeholder?: string;
  /** The value now in the URL. */
  value: string | undefined;
  onSearch: (value: string | undefined) => void;
}

/**
 * A search box that searches when it is submitted (Enter or the button), so one request is sent per
 * search and the keyboard works without any timers. It follows the URL, so clearing the filters
 * empties it.
 */
export function SearchField({ label, placeholder, value, onSearch }: SearchFieldProps) {
  const id = useId();
  const [text, setText] = useState(value ?? '');
  const [seen, setSeen] = useState(value);
  // The URL changed from outside (clear filters, back button): show it.
  if (seen !== value) {
    setSeen(value);
    setText(value ?? '');
  }

  return (
    <form
      role="search"
      aria-label={label}
      className="flex min-w-56 flex-1 flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(text.trim() || undefined);
      }}
    >
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="search"
          value={text}
          placeholder={placeholder}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="secondary" size="default">
          <SearchIcon aria-hidden="true" />
          Search
        </Button>
      </div>
    </form>
  );
}
