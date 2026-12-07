import { useState } from 'react';
import { LifeBuoyIcon } from 'lucide-react';
import { useMatch } from 'react-router';
import { useSessionUser } from '@/entities/session';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { useToastLift } from '../lib/use-toast-lift';
import { ContactSupportForm } from './contact-support-form';
import { ContactSupportSent } from './contact-support-sent';

/**
 * The Contact support button of every shop and account page, fixed at the bottom right (and lifted
 * above any toast), and the form it opens. It opens in place, so the page behind keeps its state.
 */
export function ContactSupport() {
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const { user } = useSessionUser();
  const customer = user?.kind === 'customer' ? user : null;
  // On an order page the form starts with that order, which is what most people write about.
  const pageOrderId = useMatch(routePaths.order)?.params.orderId ?? '';
  const lift = useToastLift();

  function change(next: boolean) {
    setOpen(next);
    // A new message starts blank; the number of the last one is only shown once.
    if (!next) setReference(null);
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="lg"
          style={{ bottom: `calc(1rem + ${lift}px)` }}
          className="fixed right-4 z-40 rounded-full shadow-lg transition-[bottom] duration-200 motion-reduce:transition-none"
        >
          <LifeBuoyIcon aria-hidden="true" />
          Contact support
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contact support</DialogTitle>
          <DialogDescription>
            Tell us what you need. We read every message and answer by email.
          </DialogDescription>
        </DialogHeader>
        {reference ? (
          <ContactSupportSent reference={reference} />
        ) : (
          <ContactSupportForm
            accountEmail={customer?.email ?? null}
            initialOrderId={pageOrderId}
            onSent={setReference}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
