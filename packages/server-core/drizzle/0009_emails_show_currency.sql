-- Money in emails now carries its currency sign itself, so the default confirmation text no longer
-- adds `{{currency}}` after each amount (it would read "£34.80 GBP"). Move a template to the new
-- default only while its subject and body both still equal the old default exactly, so an admin's
-- edit is never overwritten and a re-run changes nothing.
UPDATE email_templates
SET body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}}\n- Discount: {{discount}}\n- VAT: {{vat}}\n\nTotal paid: **{{total}}**\n',
    updated_at = now()
WHERE type = 'order_confirmation'
  AND subject = 'Your Fena Test Task order {{orderId}} is confirmed'
  AND body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}} {{currency}}\n- Discount: {{discount}} {{currency}}\n- VAT: {{vat}} {{currency}}\n\nTotal paid: **{{total}} {{currency}}**\n';
