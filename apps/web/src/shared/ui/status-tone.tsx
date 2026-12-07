import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

/** The meaning a figure carries, shown in the soft status colours the toasts and tinted buttons use. */
export type StatusTone = 'info' | 'success' | 'warning' | 'destructive' | 'neutral';

const TILE: Record<StatusTone, string> = {
  info: 'bg-info-soft text-info-soft-foreground',
  success: 'bg-success-soft text-success-soft-foreground',
  warning: 'bg-warning-soft text-warning-soft-foreground',
  destructive: 'bg-destructive-soft text-destructive-soft-foreground',
  neutral: 'bg-muted text-muted-foreground',
};

const DOT: Record<StatusTone, string> = {
  info: 'bg-primary-indicator',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
  neutral: 'bg-muted-foreground',
};

/** A tinted square that holds a card's icon, so each figure reads at a glance. Decorative. */
export function IconTile({
  icon: Icon,
  tone,
  className,
}: {
  icon: LucideIcon;
  tone: StatusTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-lg',
        TILE[tone],
        className,
      )}
    >
      <Icon className="size-4.5" />
    </span>
  );
}

/** A small dot in a status colour beside a status label. Decorative: the label carries the meaning. */
export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={cn('inline-block size-2 shrink-0 rounded-full', DOT[tone], className)}
    />
  );
}
