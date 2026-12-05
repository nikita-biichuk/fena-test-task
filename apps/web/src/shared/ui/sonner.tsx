import type { CSSProperties } from 'react';
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { Toaster as Sonner, toast as sonnerToast, type ToasterProps } from 'sonner';
import { useTheme } from '@/shared/lib/use-theme';

// Each rich color is a theme token pair, so a toast follows the palette in both themes and the
// contrast script checks it. Inline styles win over Sonner's own stylesheet.
const RICH_COLORS = {
  '--success-bg': 'var(--success)',
  '--success-text': 'var(--success-foreground)',
  '--success-border': 'var(--success)',
  '--error-bg': 'var(--destructive)',
  '--error-text': 'var(--destructive-foreground)',
  '--error-border': 'var(--destructive)',
  '--warning-bg': 'var(--warning)',
  '--warning-text': 'var(--warning-foreground)',
  '--warning-border': 'var(--warning)',
  '--info-bg': 'var(--primary)',
  '--info-text': 'var(--primary-foreground)',
  '--info-border': 'var(--primary)',
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius)',
} as CSSProperties;

const SUCCESS_DURATION_MS = 6000;

/** The one toast stack of the app: rich colors from the theme tokens, announced politely. */
export function Toaster(props: ToasterProps) {
  const { preference } = useTheme();
  return (
    <Sonner
      theme={preference}
      richColors
      closeButton
      className="toaster group"
      style={RICH_COLORS}
      toastOptions={{ duration: SUCCESS_DURATION_MS }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      {...props}
    />
  );
}

// A failure can be the only sign that an action did not work, so it stays until it is closed.
const error: typeof sonnerToast.error = (message, data) =>
  sonnerToast.error(message, { duration: Infinity, ...data });

/** Shows a message; the one place the app imports the toast function from. Errors stay until closed. */
export const toast = {
  success: sonnerToast.success,
  info: sonnerToast.info,
  warning: sonnerToast.warning,
  error,
  dismiss: sonnerToast.dismiss,
};
