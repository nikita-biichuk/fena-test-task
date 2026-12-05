# 0008 part 4. Look and components

**Parent**: [spec.md](spec.md)

Designed with the `ui-ux-pro-max` and `frontend-design` skills.

## Acceptance criteria

- **AC-6**: every interactive control in the web app is a shadcn component (`apps/web/src/shared/ui`, added with the shadcn CLI in the existing `radix-nova` style): Select replaces `native-select` (deleted), the date range filter is a Popover with Calendar, and no raw `<select>`, `<input type="date">` or hand rolled dropdown remains. The date filter keeps its URL parameters, their format, the time zone and the inclusive end date exactly as today. (`script`: grep, plus `review`)
- **AC-7**: the palette is deep navy with a violet blue accent, set only through theme tokens in one stylesheet. Dark theme: background `#14273f`, cards one step lighter, primary a light violet blue (about `#8b80ff`). Light theme: a blue tinted white background, navy foreground, primary a deeper violet blue (about `#5b4ee6`). One accent gradient token (violet `#7c3aed` to blue `#2563eb`) is used only for the shop header, the admin login panel and the main call to action. Status colors (success, warning, destructive) are tuned to sit on navy. (`verify` in both themes)
- **AC-8**: every text and control pair of the tokens meets WCAG AA (4.5:1 text, 3:1 large text and control borders and the focus ring) in both themes, checked by a script that reads the token values and computes the ratios (run in CI with the web tests). The focus ring is clearly visible in both themes. (`script`)
- **AC-9**: each screen has exactly one primary button styled as primary (for example Add to cart, Place order, Pay, Approve refund, Save); a dialog counts as its own screen; every other action is secondary, outline or ghost, and table row actions are always outline or ghost. (`verify`)
- **AC-17**: `/admin/login` has its own staff look, not the customer login: the navy and gradient panel, a lock mark, "Staff sign in" wording, no shop header, cart or customer links, and a note that sign in is logged. It is still reached only by typing the URL. (`verify`)
- **AC-18**: a headed Playwright run (`pnpm e2e:headed`) passes at the end, so the engineer can watch the new look. (`test`)

## Left to the builder

The exact token values within the stated colors, the admin login copy beyond the stated wording, and how each screen's primary action is chosen where the spec gives no example.
