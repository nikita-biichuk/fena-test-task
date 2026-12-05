import type { ReactNode } from 'react';
import { TriangleAlertIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/shared/ui/alert';

interface ErrorAlertProps {
  children: ReactNode;
  descriptionClassName?: string;
}

export function ErrorAlert({ children, descriptionClassName }: ErrorAlertProps) {
  return (
    <Alert variant="destructive">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertDescription className={descriptionClassName}>{children}</AlertDescription>
    </Alert>
  );
}
