import { ShieldCheckIcon } from 'lucide-react';
import { Outlet } from 'react-router';
import { Badge } from '@/shared/ui/badge';
import { BrandMark } from '@/shared/ui/brand-mark';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AdminAccount } from './admin-account';
import { AdminMobileBar } from './admin-mobile-bar';
import { AdminNav } from './admin-nav';

export function AdminLayout() {
  return (
    <div data-layout="admin" className="flex min-h-svh flex-col bg-background md:flex-row">
      <AdminMobileBar />
      {/* On a wide screen the sidebar stays put while the page scrolls, and scrolls on its own only
          when the window is too short for its links. */}
      <aside className="hidden flex-col border-r bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-svh md:w-60 md:shrink-0">
        <div className="flex flex-col items-start gap-3 px-4 py-4">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
          </span>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Admin console</Badge>
            <ThemeToggle />
          </div>
        </div>
        <AdminNav className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto" />
        <AdminAccount />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
