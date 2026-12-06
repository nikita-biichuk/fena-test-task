import { describe, expect, it } from 'vitest';
import { deletedCustomerEmail, isDeletedCustomerEmail, normalizeEmail } from './customer';

describe('deletedCustomerEmail', () => {
  it('is unique per customer, already lower case and on a domain that cannot receive mail', () => {
    const a = deletedCustomerEmail('0F3A9C1B-0000-4000-8000-000000000001');
    const b = deletedCustomerEmail('0F3A9C1B-0000-4000-8000-000000000002');
    expect(a).not.toBe(b);
    expect(a.endsWith('@deleted.invalid')).toBe(true);
    expect(normalizeEmail(a)).toBe(a);
  });
});

describe('isDeletedCustomerEmail', () => {
  it('recognises what deletedCustomerEmail builds and nothing else', () => {
    expect(
      isDeletedCustomerEmail(deletedCustomerEmail('0F3A9C1B-0000-4000-8000-000000000001')),
    ).toBe(true);
    expect(isDeletedCustomerEmail('ada@example.com')).toBe(false);
    expect(isDeletedCustomerEmail('ada@notdeleted.invalid')).toBe(false);
  });
});
