import type { ReactNode } from 'react';
import { ArrowLeftIcon, ClockIcon, KeyRoundIcon, MailIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import type { AuthKind } from '@/entities/session';
import { routePaths } from '@/shared/config';
import { Badge } from '@/shared/ui/badge';

interface AuthShellProps {
  kind: AuthKind;
  children: ReactNode;
}

const CONTENT: Record<
  AuthKind,
  { headline: string; lead: string; points: { icon: typeof MailIcon; text: string }[] }
> = {
  customer: {
    headline: 'Your orders, one email away.',
    lead: 'Log in to follow your orders, see your payments and ask for refunds.',
    points: [
      { icon: MailIcon, text: 'We email you a login link. Open it and you are in.' },
      { icon: KeyRoundIcon, text: 'No password to remember, reuse or lose.' },
      {
        icon: ClockIcon,
        text: `Each link works once and expires in ${LOGIN_LINK_TTL_MINUTES} minutes.`,
      },
    ],
  },
  admin: {
    headline: 'The back office of the Fena shop.',
    lead: 'Orders, refunds, customers and settings, for the people who run the shop.',
    points: [
      { icon: MailIcon, text: 'Use the email of your admin account.' },
      { icon: KeyRoundIcon, text: 'No password: the link in your email is the key.' },
      {
        icon: ClockIcon,
        text: `Each link works once and expires in ${LOGIN_LINK_TTL_MINUTES} minutes.`,
      },
    ],
  },
};

/**
 * Two pane frame of the login pages: the brand and what to expect on one side, the form on the
 * other. On a phone the brand pane shrinks to a header above the form.
 */
export function AuthShell({ kind, children }: AuthShellProps) {
  const content = CONTENT[kind];
  return (
    <div
      data-layout="auth"
      className="grid min-h-svh grid-rows-[auto_1fr] lg:grid-cols-[5fr_6fr] lg:grid-rows-1"
    >
      <aside className="relative flex flex-col justify-between gap-10 overflow-hidden bg-primary px-6 py-5 text-primary-foreground sm:px-10 lg:px-14 lg:py-12">
        {/* Decorative: soft squares in the spirit of stacked product boxes. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -bottom-8 hidden grid-cols-2 gap-4 lg:grid"
        >
          {[0, 1, 2, 3].map((square) => (
            <div
              key={square}
              className={
                square % 2 === 0
                  ? 'size-24 rounded-3xl bg-primary-foreground/10'
                  : 'size-24 rounded-full bg-primary-foreground/5'
              }
            />
          ))}
        </div>
        <div className="relative flex items-center justify-between gap-3">
          <NavLink to={routePaths.storefront} className="text-xl font-semibold tracking-tight">
            Fena<span className="opacity-70"> shop</span>
          </NavLink>
          {kind === 'admin' ? <Badge variant="secondary">Admin console</Badge> : null}
        </div>
        <div className="relative hidden max-w-md flex-col gap-8 lg:flex">
          <div className="flex flex-col gap-3">
            <p className="text-4xl leading-tight font-semibold tracking-tight text-balance">
              {content.headline}
            </p>
            <p className="text-base opacity-80">{content.lead}</p>
          </div>
          <ul className="flex flex-col gap-4">
            {content.points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative hidden max-w-xs text-sm opacity-70 lg:block">
          Prices exclude VAT. Furniture and electronics, shipped to the UK and Ireland.
        </p>
      </aside>
      <main className="flex flex-col justify-center px-6 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-md flex-col gap-8">
          {children}
          <NavLink
            to={kind === 'admin' ? routePaths.login : routePaths.storefront}
            className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            {kind === 'admin' ? 'Customer login' : 'Back to the shop'}
          </NavLink>
        </div>
      </main>
    </div>
  );
}
