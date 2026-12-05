import { useId, useState, type ReactNode } from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

interface ListFiltersProps {
  label: string;
  children: ReactNode;
  onClear?: () => void;
  hasFilters?: boolean;
}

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
  children: (id: string) => ReactNode;
  className?: string;
}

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
  value: string | undefined;
  onSearch: (value: string | undefined) => void;
  /** The screen has no other main action, so Search is its primary button. */
  main?: boolean;
}

/** Search box that searches on submit and follows the URL, so clearing the filters empties it. */
export function SearchField({ label, placeholder, value, onSearch, main }: SearchFieldProps) {
  const id = useId();
  const [text, setText] = useState(value ?? '');
  const [seen, setSeen] = useState(value);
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
        <Button type="submit" variant={main ? 'default' : 'secondary'}>
          <SearchIcon aria-hidden="true" />
          Search
        </Button>
      </div>
    </form>
  );
}
