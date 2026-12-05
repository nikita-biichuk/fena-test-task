import type { ComponentProps } from 'react';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';

interface DialogSubmitProps extends ComponentProps<typeof Button> {
  pending: boolean;
}

export function DialogSubmit({
  pending,
  disabled,
  type = 'submit',
  children,
  ...props
}: DialogSubmitProps) {
  return (
    <Button type={type} disabled={disabled || pending} {...props}>
      {pending ? <Spinner /> : null}
      {children}
    </Button>
  );
}
