import type { CSSProperties } from 'react';
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { Toaster as Sonner, toast, type ToasterProps } from 'sonner';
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
      toastOptions={{ duration: 6000 }}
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

/** Shows a short message; the one place the app imports the toast function from. */
export { toast };
