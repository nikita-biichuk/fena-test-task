import { ArmchairIcon, CpuIcon, PackageIcon } from 'lucide-react';
import type { ProductCategory } from '@fena-test-task/shared';
import { PRODUCT_CATEGORY_LABELS } from '@/shared/config';
import { cn } from '@/shared/lib/utils';
import { findProductIcon } from '../config/product-icons';

const CATEGORY_ICONS = { furniture: ArmchairIcon, electronics: CpuIcon } as const;

interface ProductIconProps {
  icon: string | null;
  category: ProductCategory | null;
  className?: string;
}

/** The chosen icon, else the category's; the category is also written out for screen readers. */
export function ProductIcon({ icon, category, className }: ProductIconProps) {
  const Icon = findProductIcon(icon)?.icon ?? (category ? CATEGORY_ICONS[category] : PackageIcon);
  const label = category ? PRODUCT_CATEGORY_LABELS[category] : 'General';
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
