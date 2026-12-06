import { useState } from 'react';
import { Link } from 'react-router';
import { pendingOrderIdOf } from '@/entities/account';
import { routePaths } from '@/shared/config';
import { isApiError } from '@/shared/api';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { useDeleteAccount } from '../api/delete-account-mutation';
import { deleteAccountErrorMessage } from '../model/messages';
import { PendingOrderLink } from './pending-order-link';

const sameEmail = (typed: string, email: string) =>
  typed.trim().toLowerCase() === email.trim().toLowerCase();

/** Asks for the account's email before it deletes the account for good. */
export function DeleteAccountDialog({ email }: { email: string }) {
  const [typed, setTyped] = useState('');
  const remove = useDeleteAccount();
  const dialog = useMutationDialog(remove, () => setTyped(''));
  const orderId = pendingOrderIdOf(remove.error);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button type="button" variant="outline" className="text-destructive">
          Delete account
        </Button>
      }
      title="Delete your account?"
      description="Your name and email are replaced for good and you are logged out everywhere. Your orders, payments and refunds stay for the books, without your name or email. This cannot be undone."
      confirmLabel="Delete my account"
      confirmDisabled={!sameEmail(typed, email)}
      pending={remove.isPending}
      onConfirm={() => remove.mutate({ email: typed })}
    >
      <Field>
        <FieldLabel htmlFor="delete-account-email">
          <span>
            Type <span className="font-semibold break-all">{email}</span> to confirm
          </span>
        </FieldLabel>
        <Input
          id="delete-account-email"
          type="email"
          autoComplete="off"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            if (remove.isError) remove.reset();
          }}
        />
      </Field>
      {remove.isError ? (
        <ErrorAlert>
          {deleteAccountErrorMessage(remove.error)}
          {orderId ? <PendingOrderLink orderId={orderId} /> : null}
          {isApiError(remove.error, 'CUSTOMER_HAS_OPEN_REFUND') ? (
            <>
              {' '}
              <Link
                to={routePaths.accountRefunds}
                className="font-medium underline underline-offset-4"
              >
                See my refunds
              </Link>
            </>
          ) : null}
        </ErrorAlert>
      ) : null}
    </ConfirmDialog>
  );
}
