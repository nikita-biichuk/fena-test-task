import { useQuery } from '@tanstack/react-query';
import { orderQueries, OrderTimeline } from '@/entities/order';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

interface ActivityCardProps {
  orderId: string;
  /** The private link token of a guest, sent with the request. */
  token: string | undefined;
  /** False until the order itself is loaded, so a failed refetch of the order pauses the timeline too. */
  enabled: boolean;
}

/** The order's timeline card: its own loading, error with retry and list. */
export function ActivityCard({ orderId, token, enabled }: ActivityCardProps) {
  const timeline = useQuery({ ...orderQueries.timeline(orderId, token), enabled });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h2>Activity</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {timeline.isPending ? (
          <div aria-busy="true" aria-label="Loading the activity" className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : null}
        {timeline.isError ? (
          <p className="text-sm text-muted-foreground">
            We could not load the activity.{' '}
            <button
              type="button"
              onClick={() => void timeline.refetch()}
              className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Try again
            </button>
          </p>
        ) : null}
        {timeline.data ? <OrderTimeline entries={timeline.data.entries} /> : null}
      </CardContent>
    </Card>
  );
}
