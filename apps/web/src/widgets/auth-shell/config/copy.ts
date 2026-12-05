import { ClockIcon, KeyRoundIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import type { AuthKind } from '@/entities/session';
import { routePaths } from '@/shared/config';

export interface LoginCopy {
  title: string;
  formLead: string;
  headline: string;
  lead: string;
  points: { icon: LucideIcon; text: string }[];
  backLink: { to: string; label: string } | null;
  /** Said under the form of a screen whose use is recorded. */
  loggedNote: string | null;
  verifyTarget: string;
}

export const LOGIN_COPY: Record<AuthKind, LoginCopy> = {
  customer: {
    title: 'Log in',
    formLead: 'Enter your email and we will send you a login link.',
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
    backLink: { to: routePaths.storefront, label: 'Back to the shop' },
    loggedNote: null,
    verifyTarget: 'your account',
  },
  admin: {
    title: 'Admin login',
    formLead:
      'Enter your admin email and we will send you a login link. Customer accounts cannot log in here.',
    headline: 'Staff sign in',
    lead: 'Orders, refunds, customers and settings, for the people who run the shop.',
    points: [
      { icon: MailIcon, text: 'Use the email of your admin account.' },
      { icon: KeyRoundIcon, text: 'No password: the link in your email is the key.' },
      {
        icon: ClockIcon,
        text: `Each link works once and expires in ${LOGIN_LINK_TTL_MINUTES} minutes.`,
      },
    ],
    backLink: null,
    loggedNote:
      'Every sign in to this console is logged, with the time and the address it came from.',
    verifyTarget: 'the admin console',
  },
};
