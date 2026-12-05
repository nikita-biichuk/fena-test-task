import { useQuery } from '@tanstack/react-query';
import { orderQueries, OrderTimeline } from '@/entities/order';
import { Button } from '@/shared/ui/button';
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
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : null}
        {timeline.isError ? (
          <p className="text-sm text-muted-foreground">
            We could not load the activity.{' '}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm text-primary"
              onClick={() => void timeline.refetch()}
            >
              Try again
            </Button>
          </p>
        ) : null}
        {timeline.data ? <OrderTimeline entries={timeline.data.entries} /> : null}
      </CardContent>
    </Card>
  );
}
