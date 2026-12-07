import { PackageIcon, ShieldCheckIcon } from 'lucide-react';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Skeleton } from '@/shared/ui/skeleton';
import { CardSkeleton } from '@/shared/ui/skeleton-shapes';

function PageBodySkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <CardSkeleton lines={4} />
    </div>
  );
}

/**
 * What the admin shows while its first session check runs: the sidebar and the page area where
 * they will appear, so the screen does not jump from a bare card to the real layout.
 */
export function AdminRouteFallback() {
  return (
    <div role="status" className="flex min-h-svh flex-col bg-background md:flex-row">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="contents">
        <header className="flex items-center justify-between gap-2 border-b bg-sidebar px-4 py-3 md:hidden">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
          </span>
          <Skeleton className="size-8 rounded-lg" />
        </header>
        <aside className="hidden flex-col gap-5 border-r bg-sidebar px-4 py-4 md:flex md:w-60 md:shrink-0">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
          </span>
          <Skeleton className="h-5 w-28 rounded-full" />
          {[3, 1, 3, 2].map((links, group) => (
            <div key={group} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-20" />
              {Array.from({ length: links }, (_, link) => (
                <Skeleton key={link} className="h-7 w-full rounded-lg" />
              ))}
            </div>
          ))}
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <PageBodySkeleton />
        </main>
      </div>
    </div>
  );
}

/**
 * What the shop shows while the session check of an account page runs: its header, the account
 * navigation and the footer, with the page area empty.
 */
export function StorefrontRouteFallback() {
  return (
    <div role="status" className="flex min-h-svh flex-col">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="contents">
        <header className="border-b border-border bg-background">
          <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-2 px-4">
            <span className="flex items-center gap-2.5 font-heading text-sm font-semibold tracking-tight sm:text-xl">
              <BrandMark icon={PackageIcon} tone="primary" size="responsive" />
            </span>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-40 rounded-lg max-sm:hidden" />
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
            <Skeleton className="h-9 w-full rounded-lg lg:hidden" />
            <div className="hidden rounded-xl border border-sidebar-border bg-sidebar p-2 lg:flex lg:w-56 lg:shrink-0 lg:flex-col lg:gap-1">
              {[0, 1, 2, 3, 4].map((index) => (
                <Skeleton key={index} className="h-9 w-full rounded-lg" />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <PageBodySkeleton />
            </div>
          </div>
        </main>
        <footer className="border-t bg-card">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-5 w-64 max-w-full" />
          </div>
        </footer>
      </div>
    </div>
  );
}
