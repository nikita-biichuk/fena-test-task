import { CheckIcon, ClockIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { ProductListItem } from '../model/types';

interface StockBadgeProps {
  product: Pick<ProductListItem, 'stockStatus' | 'inStock'>;
}

/** How much of a product is left, in words and an icon (never colour alone). */
export function StockBadge({ product }: StockBadgeProps) {
  switch (product.stockStatus) {
    case 'in_stock':
      return (
        <Badge variant="secondary">
          <CheckIcon aria-hidden="true" />
          In stock
        </Badge>
      );
    case 'low_stock':
      return (
        <Badge variant="outline">
          <TriangleAlertIcon aria-hidden="true" />
          {product.inStock === 1 ? 'Only 1 left' : `Only ${product.inStock} left`}
        </Badge>
      );
    case 'backorder':
      return (
        <Badge variant="outline">
          <ClockIcon aria-hidden="true" />
          Available to order
        </Badge>
      );
    case 'out_of_stock':
      return (
        <Badge variant="destructive">
          <XIcon aria-hidden="true" />
          Out of stock
        </Badge>
      );
  }
}
