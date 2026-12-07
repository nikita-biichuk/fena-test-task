import type { ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { NavLink } from 'react-router';

/** A quiet link back to the page a screen came from, with a left arrow. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      className="inline-flex min-h-6 w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring"
    >
      <ArrowLeftIcon className="size-4" aria-hidden="true" />
      {children}
    </NavLink>
  );
}
