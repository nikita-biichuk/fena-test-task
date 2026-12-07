import { useEffect, useState } from 'react';
import { useToasts } from '@/shared/ui/sonner';

const TOAST_SELECTOR = '[data-sonner-toast]';

/** Space kept between the lifted element and the toasts above which it sits. */
const GAP_PX = 12;

function stackHeight(): number {
  const tops = [...document.querySelectorAll<HTMLElement>(TOAST_SELECTOR)].map(
    (toast) => toast.getBoundingClientRect().top,
  );
  if (tops.length === 0) return 0;
  return Math.max(0, window.innerHeight - Math.min(...tops));
}

/**
 * How far something fixed at the bottom right must move up to stay above the toasts: 0 with none,
 * else the height of the stack, measured from the toasts on screen, since they stack, grow on
 * hover and animate in. The measure follows them for as long as one is shown.
 */
export function useToastLift(): number {
  const { toasts } = useToasts();
  const showing = toasts.length > 0;
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (!showing) return undefined;
    let frame = 0;
    const follow = () => {
      const height = stackHeight();
      const next = height === 0 ? 0 : Math.ceil(height + GAP_PX);
      setLift((current) => (current === next ? current : next));
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [showing]);

  return showing ? lift : 0;
}
