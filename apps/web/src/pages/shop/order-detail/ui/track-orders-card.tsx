import { Loader2Icon, MailCheckIcon, TriangleAlertIcon } from 'lucide-react';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import { requestErrorMessage, useRequestLoginLink } from '@/features/auth/request-login-link';
import { routePaths } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';

interface TrackOrdersCardProps {
  /** The email the order was placed with, which is the account the link goes to. */
  email: string;
}

/**
 * Offered to a guest after paying: "Log in to track your orders" sends a magic link to the order's
 * email. The answer is the same whether or not an account exists, as everywhere else.
 */
export function TrackOrdersCard({ email }: TrackOrdersCardProps) {
  const request = useRequestLoginLink('customer');

  if (request.isSuccess) {
    return (
      <div role="status" className="flex items-start gap-3">
        <MailCheckIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">Check your inbox</p>
          <p className="text-sm text-muted-foreground">
            If an account exists for <span className="break-all">{email}</span>, we sent a login
            link. It works once and expires in {LOGIN_LINK_TTL_MINUTES} minutes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="font-medium">Track your orders</p>
        <p className="text-sm text-muted-foreground">
          We email a one time link to <span className="break-all">{email}</span>. No password
          needed.
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={request.isPending}
        onClick={() => request.mutate({ email, next: routePaths.accountOrders })}
      >
        {request.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
        Log in to track your orders
      </Button>
      {request.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{requestErrorMessage(request.error)}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
