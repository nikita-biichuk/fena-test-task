import { useRef, type ComponentProps } from 'react';
import { useScrollEdges } from '@/shared/lib/use-scroll-edges';
import { cn } from '@/shared/lib/utils';

interface ScrollFadeProps extends ComponentProps<'div'> {
  /** Names the scroll area. With it, a scrollable area is a keyboard focusable region, so the keys can scroll it. */
  label?: string;
}

/** A horizontal scroll container that fades out at an edge with more content behind it. */
export function ScrollFade({ label, className, children, ...props }: ScrollFadeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { start, end } = useScrollEdges(ref);
  const scrollable = start || end;

  return (
    <div
      ref={ref}
      data-fade-start={start ? '' : undefined}
      data-fade-end={end ? '' : undefined}
      {...(label && scrollable ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {})}
      className={cn(
        'scroll-fade overflow-x-auto outline-none focus-visible:ring-3 focus-visible:ring-ring',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
