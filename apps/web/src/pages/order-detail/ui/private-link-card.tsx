import { useState } from 'react';
import { CheckIcon, CopyIcon, LinkIcon } from 'lucide-react';
import { Button } from '@/shared/ui/button';

/**
 * Tells a guest that the page address is the only way back to this order, and offers to copy it.
 * The private token sits in the address fragment, which browsers never send to any server.
 */
export function PrivateLinkCard() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the person can still copy the address from the bar.
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <LinkIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">Keep this page address</p>
          <p className="text-sm text-muted-foreground">
            It is your private link to this order. Anyone who has it can see the order, so do not
            share it. Log in with your account email any time to find your orders.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        onClick={() => void copy()}
      >
        {copied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {copied ? 'Link copied' : 'Copy private link'}
      </Button>
      <p role="status" className="sr-only">
        {copied ? 'Private link copied to the clipboard.' : ''}
      </p>
    </div>
  );
}
