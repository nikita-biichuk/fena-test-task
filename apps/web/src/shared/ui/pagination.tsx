import { useEffect, useId, useRef } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  type LucideIcon,
} from 'lucide-react';
import { LAST_PAGE_CURSOR } from '@fena-test-task/shared';
import { PAGE_SIZES } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { OptionSelect } from '@/shared/ui/option-select';

interface PaginationProps {
  /** The plural name of the list, such as "orders": it goes into the names of the controls. */
  noun: string;
  /** Rows on the page now. */
  count: number;
  limit: number;
  nextCursor: string | null;
  prevCursor: string | null;
  /** `null` is the first page. */
  onCursor: (cursor: string | null) => void;
  onLimit: (limit: number) => void;
}

type Action = 'first' | 'previous' | 'next' | 'last';

const SIZE_OPTIONS = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }));

// The button to focus when the one pressed has no page left to go to.
const FOCUS_INSTEAD: Record<Action, readonly Action[]> = {
  first: ['next', 'last'],
  previous: ['next', 'last'],
  next: ['previous', 'first'],
  last: ['previous', 'first'],
};

function rowsOf(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun.replace(/s$/, '') : noun}`;
}

// Says where the page sits without page numbers or totals.
function placeOf(atFirst: boolean, atLast: boolean): string {
  if (atFirst && atLast) return 'only page';
  if (atFirst) return 'first page';
  if (atLast) return 'last page';
  return 'more pages before and after';
}

interface PageButtonProps {
  label: string;
  noun: string;
  icon: LucideIcon;
  iconAfter?: boolean;
  disabled: boolean;
  onPress: () => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}

function PageButton({
  label,
  noun,
  icon: Icon,
  iconAfter,
  disabled,
  onPress,
  buttonRef,
}: PageButtonProps) {
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      aria-label={`${label} page of ${noun}`}
      disabled={disabled}
      onClick={onPress}
      className="@max-xl:w-8 @max-xl:px-0"
    >
      {iconAfter ? null : <Icon aria-hidden="true" />}
      <span className="hidden @xl:inline">{label}</span>
      {iconAfter ? <Icon aria-hidden="true" /> : null}
    </Button>
  );
}

// A button that reaches an end of the list turns itself off while it has focus, and the browser
// drops focus to the page; the page that came back moves it to a button that still works, or to
// the page size when none does.
function useKeepFocus(sizeId: string, atFirst: boolean, atLast: boolean) {
  const buttons = useRef<Partial<Record<Action, HTMLButtonElement | null>>>({});
  const pressed = useRef<Action | null>(null);
  useEffect(() => {
    const action = pressed.current;
    pressed.current = null;
    const button = action && buttons.current[action];
    if (!action || !button?.disabled) return;
    const active = document.activeElement;
    if (active !== document.body && active !== button) return;
    const next = FOCUS_INSTEAD[action]
      .map((name) => buttons.current[name])
      .find((b) => b && !b.disabled);
    (next ?? document.getElementById(sizeId))?.focus();
  }, [sizeId, atFirst, atLast]);
  return {
    press: (action: Action, go: () => void) => () => {
      pressed.current = action;
      go();
    },
    register: (action: Action) => (element: HTMLButtonElement | null) => {
      buttons.current[action] = element;
    },
  };
}

type PageButtonSpec = Pick<PageButtonProps, 'label' | 'icon' | 'iconAfter' | 'disabled'> & {
  action: Action;
  to: string | null;
};

function pageButtons(prevCursor: string | null, nextCursor: string | null): PageButtonSpec[] {
  const atFirst = prevCursor === null;
  const atLast = nextCursor === null;
  return [
    { action: 'first', label: 'First', icon: ChevronsLeftIcon, disabled: atFirst, to: null },
    {
      action: 'previous',
      label: 'Previous',
      icon: ChevronLeftIcon,
      disabled: atFirst,
      to: prevCursor,
    },
    {
      action: 'next',
      label: 'Next',
      icon: ChevronRightIcon,
      iconAfter: true,
      disabled: atLast,
      to: nextCursor,
    },
    {
      action: 'last',
      label: 'Last',
      icon: ChevronsRightIcon,
      iconAfter: true,
      disabled: atLast,
      to: LAST_PAGE_CURSOR,
    },
  ];
}

/** No page numbers and no totals: the server only says whether a page exists on either side. */
export function Pagination({
  noun,
  count,
  limit,
  nextCursor,
  prevCursor,
  onCursor,
  onLimit,
}: PaginationProps) {
  const sizeId = useId();
  const atFirst = prevCursor === null;
  const atLast = nextCursor === null;
  const { press, register } = useKeepFocus(sizeId, atFirst, atLast);
  const buttons = pageButtons(prevCursor, nextCursor);

  // Sized by the list's own width, not the window's, so the controls stay on one line beside a
  // side nav too; on a narrow list the buttons drop their words and keep their icons. The row
  // needs about 335 px, so only a list narrower than that (a 320 px phone) wraps the buttons
  // under the size picker, rather than scroll the page sideways.
  return (
    <div className="@container">
      <nav
        aria-label={`Pages of ${noun}`}
        className="flex flex-col gap-3 @4xl:flex-row @4xl:items-center @4xl:justify-between"
      >
        <p role="status" className="text-sm text-muted-foreground">
          {/* A new element on every page, so a screen reader announces a move between two pages
            that read the same. */}
          <span key={`${prevCursor}|${nextCursor}`}>
            Showing {rowsOf(count, noun)}, {placeOf(atFirst, atLast)}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Label htmlFor={sizeId} className="whitespace-nowrap">
              Rows per page
            </Label>
            <OptionSelect
              id={sizeId}
              size="sm"
              className="w-18"
              value={String(limit)}
              options={SIZE_OPTIONS}
              onChange={(value) => onLimit(Number(value))}
            />
          </div>
          <div className="flex gap-1.5">
            {buttons.map(({ action, to, ...rest }) => (
              <PageButton
                key={action}
                {...rest}
                noun={noun}
                buttonRef={register(action)}
                onPress={press(action, () => onCursor(to))}
              />
            ))}
          </div>
        </div>
      </nav>
    </div>
  );
}
