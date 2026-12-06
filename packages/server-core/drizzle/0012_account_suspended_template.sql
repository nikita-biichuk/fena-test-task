-- The email sent instead of a login link to a suspended account. An existing row is left alone, so
-- a template an admin already wrote (or a seed that ran first) is never overwritten.
INSERT INTO email_templates (type, subject, body_markdown)
VALUES (
  'account_suspended',
  'Your Fena Test Task account is suspended',
  E'Hello {{name}},\n\nSomeone asked for a login link for your Fena Test Task account, but the account is suspended, so we did not send one.\n\nPlease contact support if you think this is a mistake.\n'
)
ON CONFLICT (type) DO NOTHING;
