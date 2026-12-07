import { useEffect, useState } from 'react';
import { useToasts } from '@/shared/ui/sonner';

const TOAST_SELECTOR = '[data-sonner-toast]';
const TOASTER_SELECTOR = '[data-sonner-toaster]';

/** Space kept between the lifted element and the toasts above which it sits. */
const GAP_PX = 12;

function stackHeight(): number {
  const tops = [...document.querySelectorAll<HTMLElement>(TOAST_SELECTOR)].map(
    (toast) => toast.getBoundingClientRect().top,
  );
  if (tops.length === 0) return 0;
  return Math.max(0, window.innerHeight - Math.min(...tops));
}

/** How long the measure must read the same before it rests; longer than a toast's slide in. */
const STABLE_MS = 600;

/**
 * How far something fixed at the bottom right must move up to stay above the toasts: 0 with none,
 * else the height of the stack, measured from the toasts on screen, since they stack, grow on
 * hover and animate in. The measure runs each frame only while the stack moves: it rests once the
 * reading has held for a moment (an error toast can stay for minutes) and starts again when a
 * toast comes or goes, the pointer or focus crosses the toasts (they expand), or the window resizes.
 */
export function useToastLift(): number {
  const { toasts } = useToasts();
  const showing = toasts.length > 0;
  const [lift, setLift] = useState(0);

  useEffect(() => {
    if (!showing) return undefined;
    let frame = 0;
    let last = Number.NaN;
    let changedAt = 0;
    const follow = () => {
      const now = performance.now();
      const height = stackHeight();
      if (height !== last) {
        last = height;
        changedAt = now;
        const next = height === 0 ? 0 : Math.ceil(height + GAP_PX);
        setLift((current) => (current === next ? current : next));
      }
      frame = now - changedAt < STABLE_MS ? requestAnimationFrame(follow) : 0;
    };
    const wake = (event?: Event) => {
      const target = event?.target;
      if (target instanceof Element && !target.closest(TOASTER_SELECTOR)) return;
      changedAt = performance.now();
      if (frame === 0) frame = requestAnimationFrame(follow);
    };
    const events = ['pointerover', 'pointerout', 'focusin', 'focusout'] as const;
    for (const name of events) document.addEventListener(name, wake);
    window.addEventListener('resize', wake);
    wake();
    return () => {
      for (const name of events) document.removeEventListener(name, wake);
      window.removeEventListener('resize', wake);
      cancelAnimationFrame(frame);
    };
  }, [showing, toasts]);

  return showing ? lift : 0;
}
