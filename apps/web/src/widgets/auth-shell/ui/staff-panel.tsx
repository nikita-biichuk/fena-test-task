import { LockKeyholeIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { LoginCopy } from '../config/copy';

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
          <span
            aria-hidden="true"
            className="flex size-9 items-center justify-center rounded-lg bg-gradient-foreground/15"
          >
            <LockKeyholeIcon className="size-5" />
          </span>
          Fena Test Task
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
        <ul className="hidden flex-col gap-4 lg:flex">
          {content.points.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-foreground/15">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="pt-1.5">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
