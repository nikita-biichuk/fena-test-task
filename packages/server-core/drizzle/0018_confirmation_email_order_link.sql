-- The confirmation email now names the VAT rate and country and links to the order page. Move the
-- template to the new default only while its body still equals the previous default exactly (and
-- the subject is the default one), so an admin's edit is never overwritten and a re-run changes
-- nothing.
UPDATE email_templates
SET body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}}\n- Discount: {{discount}}\n- VAT ({{vatRatePercent}}%, {{deliveryCountry}}): {{vat}}\n\nTotal paid: **{{total}}**\n\n[View your order]({{orderUrl}})\n\nLog in with the email address of this order to see it or to ask for a refund.\n',
    updated_at = now()
WHERE type = 'order_confirmation'
  AND subject = 'Your Fena Test Task order {{orderId}} is confirmed'
  AND body_markdown = E'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}}\n- Discount: {{discount}}\n- VAT: {{vat}}\n\nTotal paid: **{{total}}**\n';
