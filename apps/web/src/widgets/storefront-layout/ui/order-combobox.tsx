import { useState, type UIEvent } from 'react';
import { ChevronsUpDownIcon } from 'lucide-react';
import { formatMoney, orderReference } from '@fena-test-task/shared';
import type { OrderSummary } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Command, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Spinner } from '@/shared/ui/spinner';
import { useOrderChoices } from '../model/use-order-choices';

/** How close to the end of the list, in pixels, the next page is asked for. */
const NEAR_END_PX = 48;

interface OrderComboboxProps {
  id: string;
  /** The picked order's ID; empty for no order. */
  value: string;
  onChange: (orderId: string) => void;
}

function orderLabel(order: OrderSummary): string {
  return `Order ${orderReference(order.id)}, ${formatDateTime(order.createdAt)}, ${formatMoney(order.totalMinor, order.currency)}`;
}

function statusText(loading: boolean, empty: boolean, search: string): string {
  if (loading) return 'Loading orders';
  if (!empty) return '';
  return search ? `No orders match “${search}”.` : 'You have no orders yet.';
}

/**
 * The shadcn Combobox over the customer's orders: a popover with a search box, newest first, the
 * next page read when the list is scrolled to its end, and the search run by the server, so the
 * list itself filters nothing.
 */
export function OrderCombobox({ id, value, onChange }: OrderComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // Kept apart from the list, which changes with every search: the pick must stay shown.
  const [chosen, setChosen] = useState<OrderSummary | null>(null);
  const { orders, loading, loadingMore, loadMore } = useOrderChoices(search, open);
  const searching = search.trim() !== '';
  const busy = loading || loadingMore;
  const empty = !busy && orders.length === 0;

  function change(next: boolean) {
    setOpen(next);
    if (!next) setSearch('');
  }

  function pick(order: OrderSummary | null) {
    setChosen(order);
    onChange(order?.id ?? '');
    change(false);
  }

  function scrolled(event: UIEvent<HTMLDivElement>) {
    const list = event.currentTarget;
    if (list.scrollHeight - list.scrollTop - list.clientHeight <= NEAR_END_PX) loadMore();
  }

  // An order named by ID alone (the page behind the form) is shown by its number until picked.
  const label = chosen?.id === value ? orderLabel(chosen) : `Order ${orderReference(value)}`;

  return (
    <Popover modal open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{value ? label : 'No order'}</span>
          <ChevronsUpDownIcon aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) gap-0 p-0">
        <Command shouldFilter={false} label="Your orders" className="rounded-lg!">
          <CommandInput
            value={search}
            onValueChange={setSearch}
            maxLength={100}
            placeholder="Search by order number or product"
          />
          <CommandList label="Orders" onScroll={scrolled}>
            {searching ? null : (
              <CommandItem value="none" data-checked={value === ''} onSelect={() => pick(null)}>
                No order
              </CommandItem>
            )}
            {orders.map((order) => (
              <CommandItem
                key={order.id}
                value={order.id}
                data-checked={value === order.id}
                aria-checked={value === order.id}
                onSelect={() => pick(order)}
              >
                {orderLabel(order)}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
        {/* Always mounted: a live region is announced only when text changes inside an existing one. */}
        <p
          role="status"
          className={
            busy || empty
              ? 'flex items-center justify-center gap-2 px-2 py-3 text-sm text-muted-foreground'
              : 'sr-only'
          }
        >
          {busy ? <Spinner className="size-4" /> : null}
          {statusText(busy, empty, search.trim())}
        </p>
      </PopoverContent>
    </Popover>
  );
}
