import { adminLinks } from '@/shared/config';
import { TextLink } from '@/shared/ui/text-link';

interface ProductLinkProps {
  productId: string;
  name: string;
  className?: string;
}

/** Opens the products list on this one product. */
export function ProductLink({ productId, name, className }: ProductLinkProps) {
  return (
    <TextLink
      to={adminLinks.product(productId)}
      label={`Open product ${name}`}
      className={className}
    >
      {name}
    </TextLink>
  );
}
