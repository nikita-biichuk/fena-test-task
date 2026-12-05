import { NavLink } from 'react-router';
import { PackageIcon } from 'lucide-react';
import { routePaths } from '@/shared/config';
import type { LoginCopy } from '../config/copy';

/** The calm side of the customer login: brand, what to expect, no gradient. */
export function CustomerPanel({ content }: { content: LoginCopy }) {
  return (
    <aside className="flex flex-col justify-between gap-10 bg-secondary px-6 py-5 text-secondary-foreground sm:px-10 lg:px-14 lg:py-12">
      <NavLink
        to={routePaths.storefront}
        className="flex w-fit items-center gap-2.5 rounded-lg font-heading text-xl font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"
        >
          <PackageIcon className="size-5" />
        </span>
        Fena Test Task
      </NavLink>
      <div className="hidden max-w-md flex-col gap-8 lg:flex">
        <div className="flex flex-col gap-3">
          <p className="font-heading text-4xl leading-tight font-semibold tracking-tight text-balance">
            {content.headline}
          </p>
          <p className="text-base">{content.lead}</p>
        </div>
        <ul className="flex flex-col gap-4">
          {content.points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="pt-1.5">{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="hidden max-w-xs text-sm lg:block">
        Prices include VAT. Furniture and electronics, shipped to the UK and Ireland.
      </p>
    </aside>
  );
}
