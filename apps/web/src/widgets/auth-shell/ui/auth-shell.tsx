import type { ReactNode } from 'react';
import { ArrowLeftIcon, ScrollTextIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import type { AuthKind } from '@/entities/session';
import { LOGIN_COPY } from '../config/copy';
import { CustomerPanel } from './customer-panel';
import { StaffPanel } from './staff-panel';

interface AuthShellProps {
  kind: AuthKind;
  children: ReactNode;
}

/** The frame of both logins; the admin one has its own panel, wording and no link to the shop. */
export function AuthShell({ kind, children }: AuthShellProps) {
  const content = LOGIN_COPY[kind];
  return (
    <div
      data-layout="auth"
      className="grid min-h-svh grid-rows-[auto_1fr] lg:grid-cols-[5fr_6fr] lg:grid-rows-1"
    >
      {kind === 'admin' ? <StaffPanel content={content} /> : <CustomerPanel content={content} />}
      <main className="flex flex-col justify-center px-6 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-md flex-col gap-8">
          {children}
          {content.backLink ? (
            <NavLink
              to={content.backLink.to}
              className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring"
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              {content.backLink.label}
            </NavLink>
          ) : null}
          {content.loggedNote ? (
            <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              <ScrollTextIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {content.loggedNote}
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
}
