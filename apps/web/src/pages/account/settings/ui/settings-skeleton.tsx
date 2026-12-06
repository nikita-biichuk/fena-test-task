import { CardSkeleton, LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The Settings page while it loads: the details form and the danger zone. */
export function SettingsSkeleton() {
  return (
    <LoadingRegion label="Loading your settings" className="flex flex-col gap-6">
      <CardSkeleton fields={4} />
      <CardSkeleton lines={2} />
    </LoadingRegion>
  );
}
