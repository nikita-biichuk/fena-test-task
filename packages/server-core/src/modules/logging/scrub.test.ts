import { describe, expect, it } from 'vitest';
import { scrubEmails } from './scrub';

describe('scrubEmails', () => {
  it('replaces addresses in an SMTP error, with or without angle brackets', () => {
    expect(
      scrubEmails(
        "Can't send mail - all recipients were rejected: 550 5.1.1 <user.name+tag@mail.example.com>: Recipient address rejected",
      ),
    ).toBe(
      "Can't send mail - all recipients were rejected: 550 5.1.1 [email]: Recipient address rejected",
    );
    expect(scrubEmails('rejected a@b.co and c@d.org, then gave up')).toBe(
      'rejected [email] and [email], then gave up',
    );
  });

  it('leaves text without an address alone', () => {
    expect(scrubEmails('connect ECONNREFUSED 127.0.0.1:1025')).toBe(
      'connect ECONNREFUSED 127.0.0.1:1025',
    );
  });
});
