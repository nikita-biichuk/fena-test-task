import { SupportLink } from '@/entities/support';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { DeleteAccountDialog } from './delete-account-dialog';

/** The one irreversible action of the account, apart from the form. */
export function DangerZone({ email }: { email: string }) {
  return (
    <Card className="ring-destructive/40">
      <CardHeader>
        <CardTitle className="text-lg text-destructive">Danger zone</CardTitle>
        <CardDescription>
          Deleting your account removes your name and email. You cannot delete it while an order
          waits for payment or a refund is still open. <SupportLink lead="Questions about it?" />
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DeleteAccountDialog email={email} />
      </CardContent>
    </Card>
  );
}
