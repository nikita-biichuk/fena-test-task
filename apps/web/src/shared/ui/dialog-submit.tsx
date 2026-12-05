import type { ComponentProps } from 'react';
import { Loader2Icon } from 'lucide-react';
import { Button } from '@/shared/ui/button';

interface DialogSubmitProps extends ComponentProps<typeof Button> {
  /** True while the mutation runs: the button shows a spinner and is off. */
  pending: boolean;
}

/** The main button of a dialog footer: a submit button that shows a spinner while the mutation runs. */
export function DialogSubmit({
  pending,
  disabled,
  type = 'submit',
  children,
  ...props
}: DialogSubmitProps) {
  return (
    <Button type={type} disabled={disabled || pending} {...props}>
      {pending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}
