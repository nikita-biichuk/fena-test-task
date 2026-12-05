# 0003. Magic link auth for customers and admins

**Date**: 2026-12-04
**Status**: Accepted

## Summary

Customers and admins log in with a magic link (a one time login link sent by email, no password). Sessions live in Postgres, so logout ends them at once. Guards protect customer and admin endpoints, and every customer read checks ownership. Admins have their own login page and their own table, and can never act as customers.

## Outcome

A seeded customer can request a link at `/login`, open it from Mailpit and land in their account. A seeded admin does the same at `/admin/login` and lands in the admin area. Logged out visitors hitting protected pages are sent to the right login page and back afterwards. Nobody can learn whether an email has an account from the login page.

## Acceptance criteria

- **AC-1**: requesting a link at `/login` always shows "If an account exists, we've sent a link", for known and unknown emails alike. A known customer gets the email in Mailpit through the outbox. An unknown email sends nothing. Both are audited (`auth.login_link_requested`, with the outcome). (`test`)
- **AC-2**: the link opens a web page that submits the token to the API with a POST. A valid token creates a session cookie (`httpOnly`, `SameSite=Lax`, `Secure` outside local dev) and lands the customer in their account. A token used twice, older than 15 minutes, or altered shows a clear error with a way to request a new link, and creates no session. (`test`)
- **AC-3**: `/admin/login` works the same way against the admins table. A customer token never opens an admin session, and an admin token never opens a customer session. (`test`)
- **AC-4**: a session lasts 7 days from its last use. After logout, the same cookie gets 401 on the next request. (`test`)
- **AC-5**: customer endpoints return 401 without a session. Admin endpoints return 401 without a session and 403 with a customer session. Customer endpoints return 403 with an admin session (admins cannot buy). A customer asking for another customer's resource gets 404. (`test`)
- **AC-6**: link requests are limited to 5 per email and 20 per IP in 15 minutes. Over the limit the API returns 429 as problem details with `Retry-After`, and the limit holds across API instances. (`test`)
- **AC-7**: with `AUTH_LOG_MAGIC_LINKS=true` the link is also printed to the API console. With `false` the link and token never appear in logs. (`test`)
- **AC-8**: in the web app the header shows a login link or the logged in customer's name with a logout action. The account area has a read only "Account info" page with the customer's name, email, delivery country and currency. `/account/*` sends a logged out visitor to `/login` and back after login, and `/admin/*` (except `/admin/login`) sends them to `/admin/login`. The storefront shows no link or button to the admin login; admins reach `/admin/login` only by typing the URL. (`verify`)
- **AC-9**: `seed-admin@example.com` (seeded) and the two seed customers can log in end to end. (`verify`)

## Constraints

- UI uses theme tokens only (`bg-primary`, `text-muted-foreground`, `border-border` and so on). No literal colors in classes or styles (`text-[#4535]`, `bg-[rgb(...)]`) and no raw palette classes (`bg-blue-500`), so the palette changes in one place.
- No password is stored or accepted anywhere.
- A login token is 32 random bytes. Only its SHA-256 hash is stored, it is single use (consumed atomically), and it expires after 15 minutes. Session IDs are stored hashed too.
- Sessions are rows in Postgres. Redis may cache them but is never the source of truth.
- Every customer read goes through an ownership check against the session's customer.
- Login emails go through the outbox and templates from spec 2.

## Non goals

- Registration, passwords, OAuth, MFA.
- Managing admins from the UI (the seed creates the first admin).
- "Log out of every device" and a list of active sessions.

## Decisions

- **UI pages are designed with the `ui-ux-pro-max` and `frontend-design` skills on the current shadcn theme**: polished, consistent pages without a separate design phase; the brief says visual design is not a priority, so no design files.
- **The link opens a web page that POSTs the token**: email scanners prefetch GET links, which would burn a single use token before the customer clicks.
- **Separate admin login page, admin table and token kind**: no ambiguity when an email exists in both, and admin and customer sessions never cross.
- **7 day sliding session**: a common balance for a shop; logout revokes it at once because sessions are server side.
- **Rate limits as in AC-6, stored in Redis**: they must hold across several API instances.

## Left to the builder

Table shapes, cookie names, session caching, the login and error page layouts (in the current shadcn style), how the web app learns who is logged in, and the audit actions beyond `auth.login_link_requested`.

## Context

The brief keeps auth out of scope, but order history, refunds and admin need to know who is asking. `docs/initial-decisions.md` already picks passwordless magic links, hashed single use tokens and Postgres sessions. Checkout (spec 4) must reveal unknown emails, so the login page must not.

## Rationale

Magic links avoid storing passwords and suit a demo with seeded accounts. Server side sessions cost a database read per request (cacheable) but make logout real. The POST step adds one page but protects single use tokens from link scanners. The runner up, signed JWT cookies, cannot be revoked without a deny list.
