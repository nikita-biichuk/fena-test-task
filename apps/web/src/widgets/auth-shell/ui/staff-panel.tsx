import { LockKeyholeIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { BrandMark } from '@/shared/ui/brand-mark';
import type { LoginCopy } from '../config/copy';
import { PanelPoints } from './panel-points';

/** The staff side of the admin login: the gradient, a lock and no way into the shop. */
export function StaffPanel({ content }: { content: LoginCopy }) {
  return (
    <aside className="relative flex flex-col justify-between gap-6 overflow-hidden bg-accent-gradient px-6 py-5 sm:px-10 lg:gap-10 lg:px-14 lg:py-12">
      <LockKeyholeIcon
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-16 hidden size-96 text-gradient-foreground/10 lg:block"
        strokeWidth={1}
      />
      <div className="relative flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5 font-heading text-xl font-semibold tracking-tight">
          <BrandMark icon={LockKeyholeIcon} tone="gradient" size="default" />
        </span>
        <Badge variant="outline" className="border-gradient-foreground text-gradient-foreground">
          Staff only
        </Badge>
      </div>
      <div className="relative flex max-w-md flex-col gap-8">
        <div className="flex flex-col gap-3">
          <p className="font-heading text-2xl leading-tight font-semibold tracking-tight text-balance lg:text-5xl">
            {content.headline}
          </p>
          <p className="hidden text-base lg:block">{content.lead}</p>
        </div>
        <PanelPoints
          points={content.points}
          tileClassName="bg-gradient-foreground/15"
          className="hidden lg:flex"
        />
      </div>
    </aside>
  );
}
