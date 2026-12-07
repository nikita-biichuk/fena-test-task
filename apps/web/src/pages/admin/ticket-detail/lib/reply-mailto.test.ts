import { describe, expect, it } from 'vitest';
import { replyMailto, replySubject } from './reply-mailto';

describe('replyMailto', () => {
  it('addresses the sender with the number and the subject', () => {
    expect(replySubject('T-3F2A9C1B', 'Where is my order?')).toBe(
      'Re: [T-3F2A9C1B] Where is my order?',
    );
    expect(replyMailto('ada@example.com', 'T-3F2A9C1B', 'Where is my order?')).toBe(
      'mailto:ada@example.com?subject=Re%3A%20%5BT-3F2A9C1B%5D%20Where%20is%20my%20order%3F',
    );
  });

  it('encodes text that would break out of the link or add a header', () => {
    const link = replyMailto("o'neil+shop@example.com", 'T-00000000', 'a&b=c?d\r\nBcc: x@y.z #1 %');
    const query = link.split('?')[1] ?? '';
    expect(link.startsWith("mailto:o'neil%2Bshop@example.com?")).toBe(true);
    expect(link.match(/\?/g)).toHaveLength(1);
    expect(query).not.toMatch(/[\r\n &#]/);
    expect(new URLSearchParams(query).get('subject')).toBe(
      'Re: [T-00000000] a&b=c?d\r\nBcc: x@y.z #1 %',
    );
  });
});
