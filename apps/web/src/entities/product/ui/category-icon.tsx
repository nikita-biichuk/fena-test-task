import { ArmchairIcon, CpuIcon, PackageIcon } from 'lucide-react';
import type { ProductCategory } from '@fena-test-task/shared';
import { cn } from '@/shared/lib/utils';

const CATEGORY_ICONS = {
  furniture: { Icon: ArmchairIcon, label: 'Furniture' },
  electronics: { Icon: CpuIcon, label: 'Electronics' },
} as const;

interface CategoryIconProps {
  category: ProductCategory | null;
  className?: string;
}

/**
 * The icon of a product category, in a soft tile. The category is also written out for screen
 * readers, so the icon is never the only signal.
 */
export function CategoryIcon({ category, className }: CategoryIconProps) {
  const { Icon, label } = category
    ? CATEGORY_ICONS[category]
    : { Icon: PackageIcon, label: 'General' };
  return (
    <span
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground',
        className,
      )}
    >
      <Icon className="size-6" aria-hidden="true" />
      <span className="sr-only">{label} product</span>
    </span>
  );
}
