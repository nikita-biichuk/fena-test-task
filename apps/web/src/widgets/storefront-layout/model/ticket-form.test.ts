import { describe, expect, it } from 'vitest';
import { charactersLeft, ticketRequestBody, validateTicketForm } from './ticket-form';

const filled = { subject: 'Help', message: 'Please', email: 'ada@example.com', orderId: '' };

describe('validateTicketForm', () => {
  it('accepts a filled form, with an email for a guest only', () => {
    expect(validateTicketForm(filled, true)).toEqual({});
    expect(validateTicketForm({ ...filled, email: '' }, false)).toEqual({});
  });

  it('asks for every missing field and a valid email', () => {
    expect(validateTicketForm({ ...filled, subject: ' ', message: '', email: '' }, true)).toEqual({
      subject: 'Enter a subject.',
      message: 'Enter a message.',
      email: 'Enter your email address.',
    });
    expect(validateTicketForm({ ...filled, email: 'nope' }, true).email).toMatch(/valid email/);
  });

  it('holds the subject to 120 characters and the message to 2000', () => {
    expect(validateTicketForm({ ...filled, subject: 'a'.repeat(121) }, false).subject).toBe(
      'Use at most 120 characters.',
    );
    expect(validateTicketForm({ ...filled, message: 'a'.repeat(2001) }, false).message).toBe(
      'Use at most 2000 characters.',
    );
    expect(validateTicketForm({ ...filled, message: 'a'.repeat(2000) }, false)).toEqual({});
  });
});

describe('charactersLeft', () => {
  it('stays quiet until the text is near the limit, then counts down', () => {
    expect(charactersLeft(10, 120)).toBeNull();
    expect(charactersLeft(96, 120)).toBe(24);
    expect(charactersLeft(120, 120)).toBe(0);
    expect(charactersLeft(1599, 2000)).toBeNull();
    expect(charactersLeft(1600, 2000)).toBe(400);
  });
});

describe('ticketRequestBody', () => {
  it('sends the email of a guest only and an order of a customer only', () => {
    expect(ticketRequestBody({ ...filled, orderId: 'abc' }, true)).toEqual({
      subject: 'Help',
      message: 'Please',
      email: 'ada@example.com',
    });
    expect(ticketRequestBody({ ...filled, orderId: 'abc' }, false)).toEqual({
      subject: 'Help',
      message: 'Please',
      orderId: 'abc',
    });
    expect(ticketRequestBody(filled, false)).not.toHaveProperty('orderId');
  });
});
