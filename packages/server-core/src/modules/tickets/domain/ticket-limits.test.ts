import { describe, expect, it } from 'vitest';
import { mayQueueConfirmation, TICKET_EMAILS_PER_ADDRESS } from './ticket-limits';

describe('mayQueueConfirmation', () => {
  it('allows the emails up to the cap and refuses the next', () => {
    expect(mayQueueConfirmation(0)).toBe(true);
    expect(mayQueueConfirmation(TICKET_EMAILS_PER_ADDRESS - 1)).toBe(true);
    expect(mayQueueConfirmation(TICKET_EMAILS_PER_ADDRESS)).toBe(false);
    expect(mayQueueConfirmation(TICKET_EMAILS_PER_ADDRESS + 4)).toBe(false);
  });
});
