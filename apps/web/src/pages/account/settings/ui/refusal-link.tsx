import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** A link inside an error alert, set off from the sentence before it. */
export function RefusalLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <>
      {' '}
      <Link to={to} className="font-medium underline underline-offset-4">
        {children}
      </Link>
    </>
  );
}
