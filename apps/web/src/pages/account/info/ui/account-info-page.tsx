import { useQuery } from '@tanstack/react-query';
import { sessionQueries } from '@/entities/session';
import { initialsOf } from '@/shared/lib/format';
import { COUNTRY_LABELS, CURRENCY_LABELS } from '@/shared/config';
import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** `/account/info`: the logged in customer's details, read only. */
export function AccountInfoPage() {
  const me = useQuery(sessionQueries.me());
  const user = me.data?.user;
  const customer = user?.kind === 'customer' ? user : null;

  return (
    <div className="flex flex-col gap-8">
      <title>Account info · Fena Test Task</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Account info</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          The details we hold for your orders. They decide your prices and VAT at checkout.
        </p>
      </header>

      {me.isPending ? (
        <LoadingRegion label="Loading your details" className="max-w-2xl">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-4">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-56" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-40 max-w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        </LoadingRegion>
      ) : null}

      {me.isError ? (
        <LoadErrorAlert
          text="We could not load your details."
          error={me.error}
          onRetry={me.refetch}
        />
      ) : null}

      {customer ? (
        <Card className="max-w-2xl">
          <CardHeader>
            <div className="flex items-center gap-4">
              <Avatar size="lg">
                <AvatarFallback>{initialsOf(customer.name)}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col gap-0.5">
                <CardTitle className="text-lg">{customer.name}</CardTitle>
                <CardDescription className="truncate">{customer.email}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <dt className="text-sm text-muted-foreground">Name</dt>
                <dd className="font-medium">{customer.name}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-sm text-muted-foreground">Email</dt>
                <dd className="font-medium break-all">{customer.email}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-sm text-muted-foreground">Delivery country</dt>
                <dd className="font-medium">{COUNTRY_LABELS[customer.deliveryCountry]}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-sm text-muted-foreground">Currency</dt>
                <dd className="font-medium">{CURRENCY_LABELS[customer.orderCurrency]}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}

      <p className="max-w-prose text-sm text-muted-foreground">
        These details are managed by our team. Contact us if something is wrong.
      </p>
    </div>
  );
}
