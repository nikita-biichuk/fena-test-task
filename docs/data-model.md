# Data model

PostgreSQL with Drizzle. Money is stored as integers in minor units (pence and cents). Each relationship line names the column that links the two tables.

Only the links inside one module are real foreign keys: `order_lines → orders`, and `customer_coupons` and `coupon_redemptions → coupons`. Links across modules store the other table's ID without a database constraint, so modules stay independent.

## Orders, payments and refunds

```mermaid
erDiagram
    customers ||--o{ orders : "customer_id"
    orders ||--|{ order_lines : "order_id"
    products ||--o{ order_lines : "product_id"
    orders ||--o{ payment_attempts : "order_id"
    customers ||--o{ payment_attempts : "customer_id"
    orders ||--o{ refunds : "order_id"
    customers ||--o{ refunds : "customer_id"
    coupons ||--o{ orders : "coupon_id"
    coupons ||--o{ customer_coupons : "coupon_id"
    customers ||--o{ customer_coupons : "customer_id"
    coupons ||--o{ coupon_redemptions : "coupon_id"
    orders ||--o| coupon_redemptions : "order_id"

    customers {
        uuid id PK
        text name
        text email UK
        text delivery_country "GB | IE"
        text order_currency "GBP | EUR"
        text status "active | suspended | deleted"
        timestamptz suspended_at
        text suspension_reason
        int completed_orders_count
        int abandoned_orders_count
        timestamptz created_at
        timestamptz updated_at
    }
    products {
        uuid id PK
        text name UK
        text short_description
        int in_stock
        bool allow_selling_when_out_of_stock
        text category "furniture | electronics | null"
        text icon
        int price_gbp_minor "null = not sold in GBP"
        int price_eur_minor "null = not sold in EUR"
        timestamptz created_at
        timestamptz updated_at
    }
    coupons {
        uuid id PK
        text code UK
        int discount_percentage
        text category "null = all lines"
        timestamptz expires_at "null = never"
        int max_redemptions "null = unlimited"
        timestamptz created_at
        timestamptz updated_at
    }
    customer_coupons {
        uuid coupon_id PK, FK
        uuid customer_id PK
        timestamptz created_at
    }
    coupon_redemptions {
        uuid id PK
        uuid coupon_id FK
        uuid customer_id
        uuid order_id UK
        text status "reserved | consumed | released"
        timestamptz created_at
        timestamptz updated_at
    }
    orders {
        uuid id PK
        uuid customer_id
        text customer_email
        text currency
        text delivery_country
        numeric vat_rate_percent
        uuid coupon_id
        text coupon_code
        int coupon_discount_percentage
        text coupon_category
        bigint subtotal_minor
        bigint discount_minor
        bigint net_minor
        bigint vat_minor
        bigint total_minor
        text payment_status "pending | paid | expired | refunded"
        timestamptz expires_at
        timestamptz paid_at
        text access_token_hash UK
        timestamptz created_at
        timestamptz updated_at
    }
    order_lines {
        uuid id PK
        uuid order_id FK
        smallint position
        uuid product_id
        text product_name
        text category
        text icon
        bigint unit_price_minor
        int quantity
        bigint subtotal_minor
        bigint discount_minor
        bigint net_minor
        bigint vat_minor
        bigint total_minor
    }
    payment_attempts {
        uuid id PK
        uuid order_id
        uuid customer_id
        bigint amount_minor
        text currency
        text outcome "succeeded | failed"
        text failure_reason
        text provider
        text provider_reference
        timestamptz created_at
    }
    refunds {
        uuid id PK
        uuid order_id
        uuid customer_id
        bigint amount_minor
        text currency
        text status "requested | approved | rejected | processing | refunded | refund_failed"
        text rejection_reason
        uuid decided_by "admin"
        timestamptz decided_at
        text simulated_outcome
        text failure_reason
        text provider_reference
        int attempts
        timestamptz processing_started_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
    }
```

## Email, login and platform tables

```mermaid
erDiagram
    email_templates ||--o{ email_outbox : "type"
    orders ||--o{ email_outbox : "target_id"
    customers ||--o{ sessions : "subject_id (kind = customer)"
    admins ||--o{ sessions : "subject_id (kind = admin)"
    customers ||--o{ login_tokens : "subject_id (kind = customer)"
    admins ||--o{ login_tokens : "subject_id (kind = admin)"
    admins ||--o{ refunds : "decided_by"

    email_templates {
        text type PK
        text subject
        text body_markdown
        text updated_by
        timestamptz updated_at
    }
    email_outbox {
        uuid id PK
        text type
        text to_email
        jsonb variables
        text status "pending | queued | sent | failed"
        text subject "rendered once"
        text body_html
        text body_text
        int attempts
        text last_error
        text target_type
        text target_id
        text request_id
        timestamptz rendered_at
        timestamptz queued_at
        timestamptz sent_at
        timestamptz failed_at
        timestamptz created_at
        timestamptz updated_at
    }
    admins {
        uuid id PK
        text name
        text email UK
        timestamptz created_at
        timestamptz updated_at
    }
    sessions {
        uuid id PK
        text session_hash UK
        text kind "customer | admin"
        uuid subject_id
        timestamptz last_used_at
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    login_tokens {
        uuid id PK
        text token_hash UK
        text kind "customer | admin"
        uuid subject_id
        timestamptz expires_at
        timestamptz consumed_at
        timestamptz created_at
    }
    orders {
        uuid id PK
    }
    customers {
        uuid id PK
    }
    refunds {
        uuid id PK
    }
```

## Support tickets

```mermaid
erDiagram
    customers ||--o{ support_tickets : "customer_id (only when logged in)"
    orders ||--o{ support_tickets : "order_id (optional)"

    support_tickets {
        uuid id PK "ticket number: T- and the first 8 characters, upper case"
        text status "open | closed"
        text email "lower case; the deleted placeholder once anonymised"
        uuid customer_id "null for a guest"
        uuid order_id "the order's ID only, no copy of its data"
        text subject "1 to 120 characters"
        text message "1 to 2000 characters"
        timestamptz created_at
        timestamptz updated_at
        timestamptz closed_at "set exactly while closed"
        timestamptz anonymised_at "set once the text and address are gone"
    }
    customers {
        uuid id PK
    }
    orders {
        uuid id PK
    }
```

A ticket is a one way message from the Contact support button, answered by email. The customer link is set only when the sender was logged in, never by matching the email, so a guest ticket is not tied to an account. A deleted account's tickets, and a ticket closed for 90 days, keep their row but lose the email, subject and message (`anonymised_at` is set, and an open ticket is closed). A ticket's confirmation email is an ordinary `email_outbox` row of type `support_ticket_received`.

These three tables stand alone, with no links:

| Table | Fields | Purpose |
| --- | --- | --- |
| `idempotency_keys` | `id`, `endpoint`, `resource_id`, `key`, `request_hash`, `status`, `lease_token`, `locked_until`, `response_status`, `response_body`, `created_at`, `expires_at` | Stores the answer to place, pay and refund for 24 h, so a retry gets the same answer and does the work only once |
| `settings` | `key`, `value` (jsonb), `updated_by`, `updated_at` | Business rules an admin can change: minutes to pay, VAT rates, refund window, quantity limit, email failure rate, support email |
| `audit_logs` | `id`, `occurred_at`, `category`, `action`, `outcome`, `actor_type`, `actor_id`, `target_type`, `target_id`, `request_id`, `metadata` (jsonb), `redacted_at` | An append-only history of every change, with before and after values |

## Key rules

- **Snapshots.** An order and its lines copy the prices, VAT rate, coupon and product names when the order is placed, and never recalculate them.
- **One successful payment per order** (a partial unique index on `payment_attempts`).
- **One open refund per order**: a refund that is not `rejected` (partial unique index).
- **Totals must add up**: `net = subtotal − discount` and `total = net + vat` (CHECK constraints).
- **A ticket is closed exactly when it has a `closed_at`**, and only a closed ticket can be anonymised (CHECK constraints).
- **Hashes only**: session IDs, login tokens and the guest order link are stored as SHA-256 hashes.

## Changes to the provided structures

- Coupons moved out of the customer record into their own tables, so a coupon can be shared and its usage counted.
- `expired: boolean` became an `expires_at` date.
- `priceList` became two nullable price columns. Null means not sold in that currency.
- Customers gained a `status`, for suspension and deletion.
