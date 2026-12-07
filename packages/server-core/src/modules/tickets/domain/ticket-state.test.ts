import { describe, expect, it } from 'vitest';
import { closeRefusal, reopenRefusal } from './ticket-state';

const open = { status: 'open', anonymisedAt: null } as const;
const closed = { status: 'closed', anonymisedAt: null } as const;
const anonymised = { status: 'closed', anonymisedAt: new Date() } as const;

describe('ticket state rules', () => {
  it('closes only an open ticket', () => {
    expect(closeRefusal(open)).toBeNull();
    expect(closeRefusal(closed)).toBe('TICKET_ALREADY_CLOSED');
  });

  it('reopens only a closed ticket that still holds its text', () => {
    expect(reopenRefusal(closed)).toBeNull();
    expect(reopenRefusal(open)).toBe('TICKET_NOT_CLOSED');
    expect(reopenRefusal(anonymised)).toBe('TICKET_ANONYMISED');
  });
});
