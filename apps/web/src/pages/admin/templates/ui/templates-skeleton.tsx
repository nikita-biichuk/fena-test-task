import { CardSkeleton, LoadingRegion } from '@/shared/ui/skeleton-shapes';

/** The wording card (subject and body) beside the preview, as the editor lays them out. */
export function TemplatesSkeleton() {
  return (
    <LoadingRegion label="Loading templates" className="grid gap-6 xl:grid-cols-2">
      <CardSkeleton fields={3} />
      <CardSkeleton lines={9} />
    </LoadingRegion>
  );
}
