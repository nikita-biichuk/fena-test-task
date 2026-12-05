import { useQuery } from '@tanstack/react-query';
import { orderQueries, OrderTimeline } from '@/entities/order';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

interface ActivityCardProps {
  orderId: string;
  token: string | undefined;
  /** False until the order is loaded, so a failed refetch of it pauses the timeline too. */
  enabled: boolean;
}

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
            {[0, 1, 2].map((index) => (
              <div key={index} aria-hidden="true" className="flex items-start gap-3">
                <Skeleton className="mt-1 size-3 shrink-0 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {timeline.isError ? (
          <LoadErrorAlert
            compact
            text="We could not load the activity."
            error={timeline.error}
            onRetry={timeline.refetch}
          />
        ) : null}
        {timeline.data ? <OrderTimeline entries={timeline.data.entries} /> : null}
      </CardContent>
    </Card>
  );
}
