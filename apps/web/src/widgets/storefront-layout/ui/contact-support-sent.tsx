import { CircleCheckIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { DialogClose, DialogFooter } from '@/shared/ui/dialog';
import { Button } from '@/shared/ui/button';

/** Shows the ticket number. It never promises an email: the confirmation can be held back, the ticket is saved either way. */
export function ContactSupportSent({ reference }: { reference: string }) {
  const heading = useRef<HTMLParagraphElement>(null);
  // The form that was focused is gone, so focus moves to the answer and a screen reader reads it.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-col gap-4" role="status">
      <div className="flex size-10 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
        <CircleCheckIcon className="size-5" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <p ref={heading} tabIndex={-1} className="text-base font-medium outline-none">
          Your message was sent. Your ticket number is{' '}
          <span className="font-mono">{reference}</span>.
        </p>
        <p className="text-sm text-muted-foreground">
          Keep the number and quote it if you write to us again. A person will answer by email.
        </p>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button">Close</Button>
        </DialogClose>
      </DialogFooter>
    </div>
  );
}
