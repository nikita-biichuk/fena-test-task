import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/shared/lib/utils';

// The vertical padding lifts the hit area to 24 px (WCAG 2.2, 2.5.8) without changing the line.
const LINK_CLASS =
  'rounded-sm py-1.5 font-medium text-primary-indicator underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:ring-3 focus-visible:ring-ring';

interface TextLinkProps {
  to: string;
  /** Says where the link goes when its visible text alone does not (a bare number or a name). */
  label?: string;
  className?: string;
  children: ReactNode;
}

/** An inline link to another admin screen: a real anchor, so it opens in a new tab and copies. */
export function TextLink({ to, label, className, children }: TextLinkProps) {
  return (
    <Link to={to} aria-label={label} className={cn(LINK_CLASS, className)}>
      {children}
    </Link>
  );
}

interface CountLinkProps extends Omit<TextLinkProps, 'children' | 'label'> {
  count: number;
  /** The accessible name, which says what the number counts and where it leads. */
  label: string;
}

/** A number that links to what it counts; a zero has nothing to open, so it is plain text. */
export function CountLink({ count, to, label, className }: CountLinkProps) {
  if (count <= 0) return <span className={cn('tabular-nums', className)}>{count}</span>;
  return (
    <TextLink
      to={to}
      label={label}
      className={cn(
        'inline-flex min-h-6 min-w-6 items-center justify-center py-0 tabular-nums',
        className,
      )}
    >
      {count}
    </TextLink>
  );
}
