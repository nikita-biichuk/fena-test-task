import type { AdminOrderAction } from '@fena-test-task/shared';

interface OrderActionCopy {
  /** The path after `/admin/orders/:id/`. */
  path: string;
  button: string;
  title: string;
  description: string;
  confirm: string;
  cancel: string;
  /** A refund only starts a process, so its confirm button is not the red one. */
  destructive: boolean;
  success: { title: string; description: string };
}

/** The words and the route of each admin order action. */
export const ORDER_ACTIONS: Record<AdminOrderAction, OrderActionCopy> = {
  expire: {
    path: 'expire',
    button: 'Expire order now',
    title: 'Expire this order now?',
    description:
      'The order closes at once, the items go back into stock and a coupon it holds is released. The customer can no longer pay it, but can order again. This cannot be undone.',
    confirm: 'Expire now',
    cancel: 'Keep it open',
    destructive: true,
    success: { title: 'Order expired', description: 'The items are back in stock.' },
  },
  resend_confirmation: {
    path: 'resend-confirmation',
    button: 'Resend confirmation email',
    title: 'Send the confirmation again?',
    description:
      'The customer gets the confirmation of this order once more, at the email stored on the order. The worker sends it within a few seconds.',
    confirm: 'Send again',
    cancel: 'Cancel',
    destructive: false,
    success: { title: 'Confirmation queued', description: 'The worker sends it shortly.' },
  },
  open_refund: {
    path: 'refund',
    button: 'Request a refund for the customer',
    title: 'Request a full refund for the customer?',
    description:
      'This opens the same refund request the customer could make, for the full amount, and it waits in the refunds queue for you to approve or reject. The usual refund window applies.',
    confirm: 'Request refund',
    cancel: 'Cancel',
    destructive: false,
    success: { title: 'Refund requested', description: 'It is waiting in the refunds queue.' },
  },
};
