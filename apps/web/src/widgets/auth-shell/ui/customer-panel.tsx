import { NavLink } from 'react-router';
import { PackageIcon } from 'lucide-react';
import { routePaths } from '@/shared/config';
import { BrandMark } from '@/shared/ui/brand-mark';
import type { LoginCopy } from '../config/copy';
import { PanelPoints } from './panel-points';

/** The calm side of the customer login: brand, what to expect, no gradient. */
export function CustomerPanel({ content }: { content: LoginCopy }) {
  return (
    <aside className="flex flex-col justify-between gap-10 bg-secondary px-6 py-5 text-secondary-foreground sm:px-10 lg:px-14 lg:py-12">
      <NavLink
        to={routePaths.storefront}
        className="flex w-fit items-center gap-2.5 rounded-lg font-heading text-xl font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <BrandMark icon={PackageIcon} tone="primary" size="default" />
      </NavLink>
      <div className="hidden max-w-md flex-col gap-8 lg:flex">
        <div className="flex flex-col gap-3">
          <p className="font-heading text-4xl leading-tight font-semibold tracking-tight text-balance">
            {content.headline}
          </p>
          <p className="text-base">{content.lead}</p>
        </div>
        <PanelPoints
          points={content.points}
          tileClassName="bg-card text-foreground ring-1 ring-border"
        />
      </div>
      <p className="hidden max-w-xs text-sm lg:block">
        Prices include VAT. Furniture and electronics, shipped to the UK and Ireland.
      </p>
    </aside>
  );
}
