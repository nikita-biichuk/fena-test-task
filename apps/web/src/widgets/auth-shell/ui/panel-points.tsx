import { cn } from '@/shared/lib/utils';
import type { LoginCopy } from '../config/copy';

interface PanelPointsProps {
  points: LoginCopy['points'];
  tileClassName: string;
  className?: string;
}

/** The icon and text list of what a login panel promises; each panel only picks the tile colour. */
export function PanelPoints({ points, tileClassName, className }: PanelPointsProps) {
  return (
    <ul className={cn('flex flex-col gap-4', className)}>
      {points.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-start gap-3 text-sm">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              tileClassName,
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="pt-1.5">{text}</span>
        </li>
      ))}
    </ul>
  );
}
