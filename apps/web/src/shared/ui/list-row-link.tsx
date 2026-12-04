import type { ReactNode } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { NavLink } from 'react-router';

interface ListRowLinkProps {
  to: string;
  /** The left side: a line of title and badges, and a line of detail. */
  children: ReactNode;
  /** The right side: the amount. */
  trailing: ReactNode;
}

/** One row of a "My ..." list: a card that links to its page, with the trailing value and a chevron. */
export function ListRowLink({ to, children, trailing }: ListRowLinkProps) {
  return (
    <NavLink
      to={to}
      className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>
      <span className="shrink-0 font-semibold tabular-nums">{trailing}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </NavLink>
  );
}
