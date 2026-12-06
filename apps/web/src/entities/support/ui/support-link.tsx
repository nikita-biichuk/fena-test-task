import { useQuery } from '@tanstack/react-query';
import { cn } from '@/shared/lib/utils';
import { supportQueries } from '../api/support-queries';

const LINK_CLASS =
  'rounded-sm font-medium underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-ring';

interface SupportLinkProps {
  /** Words before the link; they appear with it, so a line never reads "Need help?" with nothing after. */
  lead?: string;
  className?: string;
}

/**
 * The one way the app tells a person to contact support: a `mailto:` link whose text is the
 * address. It shows nothing until the address is known, and nothing if it cannot be loaded: no
 * seeded fallback, which may be stale, and no bare "contact support" that points nowhere.
 */
export function SupportLink({ lead, className }: SupportLinkProps) {
  const { data } = useQuery(supportQueries.contact());
  if (!data) return null;
  return (
    <>
      {lead ? `${lead} ` : null}
      <a href={`mailto:${data.supportEmail}`} className={cn(LINK_CLASS, className)}>
        Email {data.supportEmail}
      </a>
    </>
  );
}

/** "Need help? Email support@…", for a footer or an error page; empty until the address is known, or if it cannot be loaded. */
export function NeedHelp({ className }: { className?: string }) {
  return (
    <p className={cn('empty:hidden', className)}>
      <SupportLink lead="Need help?" className="text-foreground" />
    </p>
  );
}
