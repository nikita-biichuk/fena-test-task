# 0008 part 4. Look and components

**Parent**: [spec.md](spec.md)

Designed with the `ui-ux-pro-max` and `frontend-design` skills.

## Acceptance criteria

- **AC-6**: every interactive control in the web app is a shadcn component (`apps/web/src/shared/ui`, added with the shadcn CLI in the existing `radix-nova` style): Select replaces `native-select` (deleted), the date range filter is a Popover with Calendar, and no raw `<select>`, `<input type="date">` or hand rolled dropdown remains. The date filter keeps its URL parameters, their format, the time zone and the inclusive end date exactly as today. (`script`: grep, plus `review`)
- **AC-7** (colors superseded by AC-19): the palette is deep navy with a violet blue accent, set only through theme tokens in one stylesheet. Dark theme: background `#14273f`, cards one step lighter, primary a light violet blue (about `#8b80ff`). Light theme: a blue tinted white background, navy foreground, primary a deeper violet blue (about `#5b4ee6`). One accent gradient token (violet `#7c3aed` to blue `#2563eb`) is used only for the shop header, the admin login panel and the main call to action. Status colors (success, warning, destructive) are tuned to sit on navy. (`verify` in both themes)
- **AC-8**: every text and control pair of the tokens meets WCAG AA (4.5:1 text, 3:1 large text and control borders and the focus ring) in both themes, checked by a script that reads the token values and computes the ratios (run in CI with the web tests). The focus ring is clearly visible in both themes. (`script`)
- **AC-9**: each screen has exactly one primary button styled as primary (for example Add to cart, Place order, Pay, Approve refund, Save); a dialog counts as its own screen; every other action is secondary, outline or ghost, and table row actions are always outline or ghost. (`verify`)
- **AC-17**: `/admin/login` has its own staff look, not the customer login: the navy and gradient panel, a lock mark, "Staff sign in" wording, and no shop header, cart or customer links. No note about sign ins being logged. It is still reached only by typing the URL. (`verify`)
- **AC-18**: a headed Playwright run (`pnpm e2e:headed`) passes at the end, so the engineer can watch the new look. (`test`)

## Left to the builder

The exact token values within the stated colors, the admin login copy beyond the stated wording, and how each screen's primary action is chosen where the spec gives no example.

## Navy as the main color

Added after the engineer saw the violet blue build: the main color is deep navy, not violet.

- **AC-19** (colors superseded by AC-27): the primary color is deep navy everywhere and violet is gone from the palette. Light theme: primary buttons, links, the focus ring, selected states and the shop header are navy (`#14273f`, white text). Dark theme (navy background): primary buttons are a light blue from the navy family (about `#a5c4ff`) with navy text, since a navy button on a navy page fails the 3:1 control contrast. The accent gradient runs navy (`#14273f`) to royal blue (`#1d4ed8`) and keeps its three uses. Surfaces, borders and muted text take a cool navy tint in both themes. The contrast script passes in both themes. (`script` + `verify`)
- **AC-20**: every destructive action asks for confirmation in a shadcn AlertDialog (`role="alertdialog"`, Cancel focused first, the confirm button solid destructive) before it runs: expire coupon, reset template, reject refund (keeps its required reason) and remove an item from the cart. (`test`)
- **AC-21**: the admin settings page groups settings by topic in shadcn Tabs: Orders (minutes to pay, units per line), Tax (VAT per country), Refunds (refund window) and Email (the failure rate simulation). Each field shows whether it is copied onto each order or applies right away, so that information stays. One Save saves every changed field across tabs, a tab with unsaved changes shows a marker, and the open tab is kept in the URL (`?tab=`) so Back and reload work. (`test`)
- **AC-22**: every email is wrapped in one branded HTML layout matching the app (navy header with the brand mark, a white card, links shown as navy buttons, a quiet footer), built with email safe table markup and inline styles whose colors come from one email theme file mirroring the app tokens. The layout is applied when the email is rendered, so the stored outbox row and every retry send the same HTML; the plain text part is unchanged; the admin template preview shows the email inside the same layout. (`test` + `verify` in Mailpit)
- **AC-23**: an unknown URL shows a designed 404 page in the app's look (a navy illustration from Lucide, a short message, links back to the shop and, for an admin path, to the admin). (`test`)
- **AC-24**: an unexpected error in any route (a render error, a failed loader) shows a designed error page from a React Router error boundary at the root and on the shop, account and admin layouts, with "Try again" and "Go home", never a blank screen or the default router error. (`test`)
- **AC-25**: every screen that loads data shows a skeleton shaped like its content while loading (lists, tables, detail pages, cards, the dashboard), and a designed error state with a retry button when the load fails. (`test` + `verify`)
- **AC-26**: short feedback messages (saved, copied, retried, approved, failed actions) are toasts from the shadcn Sonner component with rich colors in the app's tokens, announced to screen readers; inline alerts stay only for form field errors and failed page loads. (`test`)
- **AC-26a**: a toast is not one flat fill: it is a soft tint of its status (success, error, warning, info) fading into the popover color, with a stripe of the solid status color on its leading edge and the text in a deep ink of that status, in both themes; each ink passes the contrast script on the tint and on the popover. (`script` + `verify`)
- **AC-26b**: the dim behind a dialog or confirm is black in both themes, never the foreground color, which turns it white in dark. (`verify`)
- **AC-26c**: on a wide screen the admin sidebar stays in place while the page content scrolls; it scrolls on its own only when the window is too short for its links. (`verify`)
- **AC-26d**: on a phone the admin and the account nav open in the shadcn Sheet from the left, never a sideways scrolling row: the admin from a menu button in a sticky top bar (the sheet also holds the account and Log out), the account from a button naming the open page; following a link closes the sheet and focus goes back to its button. (`test` + `verify`)
- **AC-26e**: every loading skeleton has the shape of its loaded page: the same cards, sections and columns, a table skeleton with the list's real column titles and as many rows as the page size, a pager skeleton under every paged list (account lists, the admin tables and the redemptions card), stacked cards on a phone where the loaded list stacks, and a first visit of a guarded area shows that area's frame (sidebar or shop header) rather than one generic card. (`verify`)
