import { useState } from 'react';
import { MenuIcon, ShieldCheckIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { AdminAccount } from './admin-account';
import { AdminNav } from './admin-nav';

/** The admin header below `md`: the brand, the theme and a menu button that opens the nav in a sheet. */
export function AdminMobileBar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b bg-sidebar px-4 py-3 text-sidebar-foreground md:hidden">
      <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
        <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
      </span>
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open admin menu">
              <MenuIcon aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className="gap-0 bg-sidebar text-sidebar-foreground"
          >
            <SheetHeader className="items-start gap-3">
              <SheetTitle className="sr-only">Admin menu</SheetTitle>
              <span className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
                <BrandMark icon={ShieldCheckIcon} tone="primary" size="small" />
              </span>
              <Badge variant="secondary">Admin console</Badge>
            </SheetHeader>
            <AdminNav
              className="min-h-0 flex-1 overflow-y-auto"
              onNavigate={() => setOpen(false)}
            />
            <AdminAccount />
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
