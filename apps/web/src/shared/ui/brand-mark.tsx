import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

const TONES = {
  primary: 'bg-primary text-primary-foreground',
  gradient: 'bg-gradient-foreground/15',
} as const;

const SIZES = {
  small: { tile: 'size-8', icon: 'size-4' },
  default: { tile: 'size-9', icon: 'size-5' },
  responsive: { tile: 'size-8 sm:size-9', icon: 'size-4 sm:size-5' },
} as const;

interface BrandMarkProps {
  icon: LucideIcon;
  tone: keyof typeof TONES;
  size: keyof typeof SIZES;
}

/** The rounded icon tile and the shop name; the caller supplies the link or span around it. */
export function BrandMark({ icon: Icon, tone, size }: BrandMarkProps) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn('flex items-center justify-center rounded-lg', SIZES[size].tile, TONES[tone])}
      >
        <Icon className={SIZES[size].icon} />
      </span>
      Fena Test Task
    </>
  );
}
