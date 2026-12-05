import { ClockIcon, KeyRoundIcon, MailIcon, type LucideIcon } from 'lucide-react';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import type { AuthKind } from '@/entities/session';
import { routePaths } from '@/shared/config';

interface LoginCopy {
  /** Page title and heading of the login and verify pages. */
  title: string;
  /** Line under the heading of the request form. */
  formLead: string;
  /** Headline of the brand pane. */
  headline: string;
  /** Line under the headline of the brand pane. */
  lead: string;
  points: { icon: LucideIcon; text: string }[];
  /** The link under the form, back to where the person likely came from. */
  backLink: { to: string; label: string };
  /** Where the verify page says the login leads, as in "Continue to your account". */
  verifyTarget: string;
}

/** Every string of the login pages that depends on who is logging in. */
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
    verifyTarget: 'your account',
  },
  admin: {
    title: 'Admin login',
    formLead:
      'Enter your admin email and we will send you a login link. Customer accounts cannot log in here.',
    headline: 'The back office of Fena Test Task.',
    lead: 'Orders, refunds, customers and settings, for the people who run the shop.',
    points: [
      { icon: MailIcon, text: 'Use the email of your admin account.' },
      { icon: KeyRoundIcon, text: 'No password: the link in your email is the key.' },
      {
        icon: ClockIcon,
        text: `Each link works once and expires in ${LOGIN_LINK_TTL_MINUTES} minutes.`,
      },
    ],
    backLink: { to: routePaths.login, label: 'Customer login' },
    verifyTarget: 'the admin console',
  },
};
