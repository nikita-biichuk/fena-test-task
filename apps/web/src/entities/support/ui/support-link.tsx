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
 * address. It shows nothing until the address is known, and plain words if it cannot be loaded,
 * so there is never a link to a wrong or missing address.
 */
export function SupportLink({ lead, className }: SupportLinkProps) {
  const { data, isError } = useQuery(supportQueries.contact());
  if (data) {
    return (
      <>
        {lead ? `${lead} ` : null}
        <a href={`mailto:${data.supportEmail}`} className={cn(LINK_CLASS, className)}>
          Email {data.supportEmail}
        </a>
      </>
    );
  }
  return isError ? (
    <>
      {lead ? `${lead} ` : null}
      <span>Contact support.</span>
    </>
  ) : null;
}

/** "Need help? Email support@…", for a footer or an error page; empty until the address is known. */
export function NeedHelp({ className }: { className?: string }) {
  return (
    <p className={cn('empty:hidden', className)}>
      <SupportLink lead="Need help?" className="text-foreground" />
    </p>
  );
}
