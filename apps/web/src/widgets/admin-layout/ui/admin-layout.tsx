import { NavLink, Outlet } from 'react-router';
import { Badge } from '@/shared/ui/badge';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { AdminAccount } from './admin-account';

const adminLinks = [
  { to: routePaths.admin, label: 'Dashboard', end: true },
  { to: routePaths.adminRefunds, label: 'Refunds', end: false },
];

export function AdminLayout() {
  return (
    <div data-layout="admin" className="flex min-h-svh flex-col bg-muted/40 md:flex-row">
      <aside className="flex flex-col border-b bg-sidebar text-sidebar-foreground md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-4 py-4 md:flex-col md:items-start md:gap-3">
          <span className="text-lg font-semibold tracking-tight">Fena</span>
          <Badge variant="secondary">Admin console</Badge>
        </div>
        <nav
          aria-label="Admin"
          className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible md:pb-0"
        >
          {adminLinks.map((link) => (
            <Button key={link.to} asChild variant="ghost" size="sm" className="justify-start">
              <NavLink to={link.to} end={link.end}>
                {link.label}
              </NavLink>
            </Button>
          ))}
          <Button asChild variant="outline" size="sm" className="justify-start md:mt-6">
            <NavLink to={routePaths.storefront}>Back to shop</NavLink>
          </Button>
        </nav>
        <AdminAccount />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
