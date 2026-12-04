-- Databases seeded before spec 5 hold the old default `order_confirmation` text, which has no
-- subtotal, discount or VAT. Move a template to the new default only while its body still equals
-- the old default exactly, so an admin's edit is never overwritten and a re-run changes nothing.
UPDATE email_templates
SET body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}} {{currency}}\n- Discount: {{discount}} {{currency}}\n- VAT: {{vat}} {{currency}}\n\nTotal paid: **{{total}} {{currency}}**\n',
    updated_at = now()
WHERE type = 'order_confirmation'
  AND body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\nTotal paid: **{{total}} {{currency}}**\n';
