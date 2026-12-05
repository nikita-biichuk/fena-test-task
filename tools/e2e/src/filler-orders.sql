-- History for the end to end database: 24 older orders of the Irish seed customer (a third paid, the
-- rest expired), so the admin orders list has more than one page and the dashboard has numbers
-- from the start. They sit below every order a journey places (newest first). The journeys use the
-- UK seed customer, so none of this shows up in their account pages.
do $$
declare
  customer uuid;
  product uuid;
  product_name text := 'Reusable Shopping Bag';
  unit bigint := 549;
  qty integer;
  subtotal bigint;
  vat bigint;
  stamp timestamptz;
  new_order uuid;
  paid boolean;
begin
  select id into strict customer from customers where email = 'seed-customer-ie@example.com';
  select id into strict product from products where name = product_name;
  for n in 1..24 loop
    qty := (n % 3) + 1;
    subtotal := unit * qty;
    vat := round(subtotal * 0.23);
    stamp := now() - interval '2 hours' - (n * interval '9 minutes');
    paid := n % 3 = 0;
    insert into orders (
      customer_id, customer_email, currency, delivery_country, vat_rate_percent,
      subtotal_minor, discount_minor, net_minor, vat_minor, total_minor,
      payment_status, expires_at, paid_at, access_token_hash, created_at, updated_at
    ) values (
      customer, 'seed-customer-ie@example.com', 'EUR', 'IE', 23,
      subtotal, 0, subtotal, vat, subtotal + vat,
      case when paid then 'paid' else 'expired' end, stamp + interval '10 minutes',
      case when paid then stamp + interval '2 minutes' end,
      md5(random()::text || n::text), stamp, stamp
    ) returning id into new_order;
    insert into order_lines (
      order_id, position, product_id, product_name, category, unit_price_minor, quantity,
      subtotal_minor, discount_minor, net_minor, vat_minor, total_minor
    ) values (
      new_order, 0, product, product_name, null, unit, qty,
      subtotal, 0, subtotal, vat, subtotal + vat
    );
  end loop;
end
$$;
