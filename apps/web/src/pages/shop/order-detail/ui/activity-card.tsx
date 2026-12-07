import { useQuery } from '@tanstack/react-query';
import { orderQueries, OrderTimeline, OrderTimelineSkeleton } from '@/entities/order';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';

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
          <LoadingRegion label="Loading the activity">
            <OrderTimelineSkeleton />
          </LoadingRegion>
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
