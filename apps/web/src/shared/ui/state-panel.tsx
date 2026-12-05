import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

/** The icon tile that is not the brand mark; the login points use the same one. */
export const NEUTRAL_TILE = 'bg-card text-foreground ring-1 ring-border';

const TONES = {
  neutral: NEUTRAL_TILE,
  destructive: 'bg-destructive text-destructive-foreground',
} as const;

const SIZES = {
  page: { root: 'gap-6 py-12 sm:py-20', halo: 'size-32', tile: 'size-20', icon: 'size-9' },
  section: {
    root: 'gap-4 rounded-xl border border-dashed border-border bg-card p-8',
    halo: 'size-20',
    tile: 'size-12',
    icon: 'size-6',
  },
} as const;

interface StatePanelProps {
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  /** `inline` is one row for a small card; the others are centred blocks. */
  size: keyof typeof SIZES | 'inline';

  title: string;
  /** Large numerals above the title, such as a status code. */
  eyebrow?: string;
  role?: 'alert' | 'status';
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** A centred message with an icon: the one shape of the 404, error and failed load states. */
export function StatePanel({
  icon: Icon,
  tone = 'neutral',
  size,
  title,
  eyebrow,
  role,
  actions,
  className,
  children,
}: StatePanelProps) {
  if (size === 'inline') {
    return (
      <div
        role={role}
        className={cn(
          'flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm',
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full',
            TONES[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-medium">{title}</p>
          {children ? <div className="text-muted-foreground">{children}</div> : null}
        </div>
        {actions}
      </div>
    );
  }
  const sizes = SIZES[size];
  const Title = size === 'page' ? 'h1' : 'p';
  return (
    <div
      role={role}
      className={cn('flex flex-col items-center text-center', sizes.root, className)}
    >
      <span
        aria-hidden="true"
        className={cn('flex items-center justify-center rounded-full bg-muted', sizes.halo)}
      >
        <span
          className={cn('flex items-center justify-center rounded-full', sizes.tile, TONES[tone])}
        >
          <Icon className={sizes.icon} />
        </span>
      </span>
      <div className="flex max-w-md flex-col items-center gap-2">
        {eyebrow ? (
          <p
            aria-hidden="true"
            className="font-heading text-6xl font-semibold text-primary-indicator"
          >
            {eyebrow}
          </p>
        ) : null}
        <Title
          className={cn(
            'font-heading font-semibold tracking-tight text-balance',
            size === 'page' ? 'text-2xl sm:text-3xl' : 'text-lg',
          )}
        >
          {title}
        </Title>
        {children ? <div className="text-muted-foreground text-pretty">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
