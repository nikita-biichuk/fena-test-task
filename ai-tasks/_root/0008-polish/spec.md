# 0008. Polish

**Date**: 2026-12-05
**Status**: Accepted

## Summary

A finishing pass over the whole app before review, in four ordered parts on one branch (`feat/polish`) and one PR: small fixes from the final verify, clean code and structure, product creation with a chosen icon, and a deep navy look built only from shadcn components with a staff only admin login. Behavior stays the same everywhere except where an acceptance criterion changes it.

## Outcome

A reviewer opening any file finds short, readable code in the place the architecture says it belongs, and a person opening the app sees a distinctive deep navy shop where the main action on every screen is obvious. An admin can add a new product and give it an icon.

## Parts, built in this order

Each part is built, reviewed, fixed and tidied before the next starts, so a reviewer can tell a refactor from a regression.

1. [fixes.md](fixes.md): the final verify findings (AC-12 to AC-15).
2. [code.md](code.md): clean code, backend structure, FSD 2.1 (AC-1 to AC-5).
3. [products.md](products.md): create product and the icon picker (AC-10, AC-11).
4. [look.md](look.md): shadcn everywhere, the palette, contrast, primary buttons, the admin login, a headed run, navy as the main color, confirm dialogs, settings tabs, branded emails, error pages, skeletons and toasts (AC-6 to AC-9, AC-17 to AC-26).

Code comes before products and look, so new code is written once in the clean shape and no file is restyled twice.

### Added after the first merge

Built in this order on one new branch, with the same build, review, fix and tidy loop per part:

7. [palette.md](palette.md): the engineer's theme with navy as the action color (AC-27 to AC-29).
8. [paging.md](paging.md): one pagination component with page size and First, Previous, Next, Last (AC-30 to AC-32).
9. [accounts.md](accounts.md): suspension, self service, deletion as anonymisation, the account area (AC-33 to AC-40).
10. [admin-links.md](admin-links.md): every admin reference links to the filtered list or page it points at, with removable filter chips (AC-42 to AC-45). Built on its own branch after part 9 merged, together with the header, toast, dialog, sidebar and pager nits (AC-26a to AC-26c, AC-30a, AC-37a).
11. [maintenance.md](maintenance.md): an hourly maintenance sweeper that purges old sessions, login tokens, sent emails and expired idempotency keys (AC-46, AC-47). Built on the same branch after part 10's loop.
12. [support.md](support.md): an admin editable support email, linked wherever the app says to contact support, in the shop footer and in every email (AC-48 to AC-50). Built on the same branch after part 11.

The palette comes first and the account area last, so the new account screens are built once on the final theme and the final pager.

## Already shipped on this branch

- **AC-16**: `pnpm dev` runs `setup:env` and `infra:up` first; `infra:up` starts Docker Desktop when it is not running (macOS and Windows) and then the compose services. The web app runs on port 3000 and the api on 8888. The browser calls the api directly at `VITE_API_URL` (default `http://localhost:8888/api`) with `credentials: 'include'`; there is no dev proxy; the api allows the web origin with credentials and exposes `Retry-After`. Committed as the first commit of `feat/polish`. (`test` + `verify`)

## Constraints (all parts)

- No new behavior beyond what the acceptance criteria name.
- All rules of root `AGENTS.md` stay true (module boundaries, audit in the same transaction, cursor paging, rate limits, WCAG AA, theme tokens only). Where the `clean-code` skill and the repo rules differ, the repo rules win.
- Every existing Vitest test and Playwright journey passes after each part. A test may change only for a moved path, or for how it operates a control that a part replaced (for example a shadcn Select instead of a native one); labels and accessible names stay the same.
- Nested `AGENTS.md` files are updated in the part that moves a path, a slice or a convention they name.
- `pnpm install --frozen-lockfile` and the five checks pass after each part, and `pnpm e2e` after parts 3 and 4.

## Non goals

- Product images or uploads, deleting products, bulk product import.
- A new navigation structure beyond the admin login, the primary button rule and the account area (part 9).
- Embedding Bull Board in the admin layout (it stays its own page behind the admin guard).
- Further dev workflow changes beyond AC-16.

## Decisions

- **Four ordered parts in one PR**: one review cannot tell a regression from a refactor across all of it; ordered parts keep each review small while the engineer still reviews one PR.
- **Palette is deep navy, with royal blue only in the accent gradient**: the engineer picked the navy (`#14273f`); a first violet blue accent was replaced by navy after they saw it (AC-19).
- **FSD 2.1 pages first, applied strictly**: the official current approach, enforced by Steiger's recommended rules with nothing turned off; single use code stays in its page, shared code moves down a layer.
- **Product icons are curated Lucide keys, not uploads**: no file storage, consistent look, and the brief needs no images.
- **Bull Board stays a separate page**: it is a library's own app; embedding adds work and no safety.

## Context

The engineer reviewed the finished app (specs 0001 to 0007) and found comment heavy code, non shadcn controls in the admin, a plain white and green look with no clear main button, and a customer style admin login, and asked for product creation with an icon. The final verify (`ai-tasks/_root/reviews/2026-12-05-final-verify.md`) found the email currency wording, the template preview rate limit, the HydrateFallback warning and the pnpm notice. An Opus cross check of the first draft split it into these parts and settled the open decisions now written in each part.
