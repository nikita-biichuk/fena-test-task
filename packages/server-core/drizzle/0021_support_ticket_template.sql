-- The confirmation sent to whoever files a support ticket. An existing row is left alone, so a
-- template an admin already wrote (or a seed that ran first) is never overwritten.
INSERT INTO email_templates (type, subject, body_markdown)
VALUES (
  'support_ticket_received',
  'We got your message, ticket {{ticketNumber}}',
  E'Hello,\n\nWe got your message and a person will answer by email. Your ticket number is **{{ticketNumber}}**.\n\nPlease keep the number and quote it if you write to us again.\n'
)
ON CONFLICT (type) DO NOTHING;
