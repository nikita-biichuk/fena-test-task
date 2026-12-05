import type { ReactNode } from 'react';

interface AdminPageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Buttons that sit beside the title (a create button, a range switch). */
  actions?: ReactNode;
}

/** The top of every admin page: the document title, the one `h1`, a line of help and the page's actions. */
export function AdminPageHeader({ title, description, actions }: AdminPageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <title>{`${title} · Fena Test Task admin`}</title>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
