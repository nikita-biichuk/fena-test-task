import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  hint: string;
  action?: ReactNode;
}

/** A list or an area with nothing in it yet, with what to do about it. */
export function EmptyState({ icon: Icon, title, hint, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
      <Icon className="size-8 text-muted-foreground" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <p className="text-lg font-medium">{title}</p>
        <p className="text-muted-foreground">{hint}</p>
      </div>
      {action}
    </div>
  );
}
