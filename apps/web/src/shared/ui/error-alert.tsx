import type { ReactNode } from 'react';
import { TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/shared/ui/alert';

interface ErrorAlertProps {
  children: ReactNode;
  /** Classes for the text block, such as `flex flex-wrap items-center gap-3` to put a button beside it. */
  descriptionClassName?: string;
}

/** A destructive alert with the warning icon: the one way a failure is shown on a page or in a dialog. */
export function ErrorAlert({ children, descriptionClassName }: ErrorAlertProps) {
  return (
    <Alert variant="destructive">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertDescription className={descriptionClassName}>{children}</AlertDescription>
    </Alert>
  );
}
