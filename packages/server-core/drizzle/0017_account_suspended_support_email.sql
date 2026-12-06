-- The suspended account email now names the support address instead of telling the reader to
-- "contact support". Move the template to the new default only while its subject and body both
-- still equal the old default exactly, so an admin's edit is never overwritten and a re-run
-- changes nothing.
UPDATE email_templates
SET body_markdown = E'Hello {{name}},\n\nSomeone asked for a login link for your Fena Test Task account, but the account is suspended, so we did not send one.\n\nPlease email {{supportEmail}} if you think this is a mistake.\n',
    updated_at = now()
WHERE type = 'account_suspended'
  AND subject = 'Your Fena Test Task account is suspended'
  AND body_markdown = E'Hello {{name}},\n\nSomeone asked for a login link for your Fena Test Task account, but the account is suspended, so we did not send one.\n\nPlease contact support if you think this is a mistake.\n';
