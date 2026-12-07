import type { AdminOrderDetail } from '@fena-test-task/shared';
import { formatMoney } from '@fena-test-task/shared';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge } from '@/entities/payment';
import { adminLinks } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { TextLink } from '@/shared/ui/text-link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

export function PaymentsCard({
  payments,
  orderId,
}: {
  payments: AdminOrderDetail['payments'];
  orderId: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Payment attempts
        </CardTitle>
      </CardHeader>
      <CardContent>
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one has tried to pay this order yet.</p>
        ) : (
          <Table aria-label="Payment attempts" style={{ minWidth: '28rem' }}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Time</TableHead>
                <TableHead scope="col">Outcome</TableHead>
                <TableHead scope="col">Amount</TableHead>
                <TableHead scope="col">Provider reference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    <time dateTime={payment.createdAt}>{formatDateTime(payment.createdAt)}</time>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      <PaymentOutcomeBadge outcome={payment.outcome} />
                      {payment.reason ? (
                        <span className="text-xs text-muted-foreground">
                          {PAYMENT_FAILURE_LABELS[payment.reason]}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatMoney(payment.amountMinor, payment.currency)}
                  </TableCell>
                  <TableCell className="font-mono text-xs break-all text-muted-foreground">
                    {payment.providerReference ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {payments.length > 0 ? (
          <TextLink to={adminLinks.transactions({ orderId })} className="mt-3 inline-block text-sm">
            All payments of this order
          </TextLink>
        ) : null}
      </CardContent>
    </Card>
  );
}
