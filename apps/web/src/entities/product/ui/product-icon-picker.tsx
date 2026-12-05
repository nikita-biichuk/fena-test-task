import { useState } from 'react';
import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import { PRODUCT_ICON_KEYS } from '@fena-test-task/shared';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';
import { PRODUCT_ICONS, findProductIcon } from '../config/product-icons';

interface ProductIconPickerProps {
  id: string;
  /** The stored key; one the list no longer holds counts as none. */
  value: string | null;
  onChange: (key: string | null) => void;
  disabled?: boolean;
}

function matching(query: string) {
  const needle = query.trim().toLowerCase();
  return PRODUCT_ICON_KEYS.filter(
    (key) =>
      needle === '' ||
      key.includes(needle) ||
      PRODUCT_ICONS[key].label.toLowerCase().includes(needle),
  );
}

/** A button that opens a searchable grid of the curated icons; arrow keys move, Enter picks. */
export function ProductIconPicker({ id, value, onChange, disabled }: ProductIconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = findProductIcon(value);
  const keys = matching(query);
  const CurrentIcon = current?.icon;

  function change(next: boolean) {
    setOpen(next);
    if (!next) setQuery('');
  }

  function pick(key: string | null) {
    onChange(key);
    change(false);
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={`Icon: ${current ? current.label : 'category icon'}`}
          className="w-full justify-between font-normal"
          disabled={disabled}
        >
          <span className="flex min-w-0 items-center gap-2">
            {CurrentIcon ? <CurrentIcon aria-hidden="true" /> : null}
            <span className="truncate">{current ? current.label : 'Category icon'}</span>
          </span>
          <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="relative">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search icons"
            placeholder="Search icons"
            autoComplete="off"
            className="pl-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {/* Always mounted: a live region is announced only when text changes inside an existing one. */}
        <p
          role="status"
          className={keys.length === 0 ? 'py-4 text-center text-muted-foreground' : 'sr-only'}
        >
          {keys.length === 0 ? `No icon matches \u201c${query.trim()}\u201d.` : ''}
        </p>
        {keys.length > 0 ? (
          <ToggleGroup
            type="single"
            aria-label="Icons"
            value={current ? (value ?? '') : ''}
            onValueChange={(key) => (key ? pick(key) : change(false))}
            spacing={1}
            className="grid w-full grid-cols-6"
          >
            {keys.map((key) => {
              const { icon: Icon, label } = PRODUCT_ICONS[key];
              return (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  aria-label={label}
                  title={label}
                  className="h-10 w-full data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground dark:data-[state=on]:bg-foreground dark:data-[state=on]:text-background dark:data-[state=on]:hover:bg-foreground dark:data-[state=on]:hover:text-background"
                >
                  <Icon aria-hidden="true" />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={() => pick(null)}>
          Use the category icon
        </Button>
      </PopoverContent>
    </Popover>
  );
}
