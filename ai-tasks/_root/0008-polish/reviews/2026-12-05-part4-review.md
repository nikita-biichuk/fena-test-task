# Review, feat/polish (part 4: 5491639, 00549be, 4b8c3af), 2026-12-05

**Reviewed by**: claude-opus-5-5 (author on Sonnet)
**Scope**: 85 files, branch `feat/polish` vs `5031ec2` (part 4 only)
**Verdict**: Changes requested

## Summary

Part 4 replaces the native select, date and datetime inputs, the `<details>` and the native checkbox with shadcn Select (through `OptionSelect`), `DatePicker`/`DateTimeField` (Popover and Calendar), Collapsible and the Radix Checkbox. It adds the navy and violet blue palette as 6 digit hex tokens with a contrast script that runs as a Vitest test, makes status badges solid, adds a `cta` gradient and an `inverse` button, sets one primary per screen, and gives the admin login a staff panel. An ESLint rule with fixtures bans native select and date inputs. The date range conversion is correct by construction: local `new Date(y, m, d)` and local getters, URL text unchanged, inclusive `min`/`max`. The code is tidy and well documented in the decision log. I ran the web Vitest suite (259 pass, contrast test included), `pnpm contrast`, ESLint on `apps/web`, the web typecheck, Steiger, the lint-tests fixtures (85 pass) and Prettier on the changed files, and all of them pass. I did not run `pnpm e2e` or the headed run, so AC-18 is unverified here. One Major: making `destructive` a solid button left a second filled action, "Expire coupon", on the coupon detail page next to its primary (AC-9). Also: the `inverse` hover and open states drop below 4.5:1, which the script cannot see; a few real token pairs are missing from the script; and the "Staff sign in" wording is hidden below `lg`.

## Major

### 🟠 Coupon detail page has a second filled action: a solid red "Expire coupon" next to the primary "Assign", `apps/web/src/pages/admin/coupons/ui/expire-coupon-dialog.tsx:25`
**Problem**: D-47 changed the `destructive` Button variant from tinted (`bg-destructive/10 text-destructive`) to solid (`bg-destructive text-destructive-foreground shadow-sm`, `shared/ui/button.tsx:19-20`). The page level dialog trigger "Expire coupon" still uses `variant="destructive"`, shown in the coupon detail header (`admin-coupon-detail-page.tsx:52`). The same screen has the solid violet primary "Assign" (`assign-coupon-form.tsx`). So the screen now has two filled, shadowed buttons in competing colors.
**Why it matters**: AC-9 says each screen has exactly one primary and "every other action is secondary, outline or ghost". A solid destructive is none of those. D-46 allows a destructive only as a dialog's own main button (`DialogActions`), not as a trigger on the page. `primary-actions.test.tsx` counts only `default`/`cta`, so it cannot catch this.
**Suggested fix**: Make the trigger `variant="outline"` with destructive text and icon (for example `text-destructive` with an `input` border), and keep the solid destructive only for "Expire now" inside the dialog. Then extend `primary-actions.test.tsx` to count `data-variant="destructive"` outside dialogs and add the coupon detail screen.
**Status**: fixed. "Expire coupon" is `outline` with destructive text, the solid destructive stays on "Expire now" only, and `primary-actions.test.tsx` counts a solid destructive outside a dialog and covers the coupon page (D-46).

## Minor

### 🟡 `inverse` hover and open states fall below 4.5:1, and the script cannot see it, `apps/web/src/shared/ui/button.tsx:22-23`
**Problem**: `hover:bg-gradient-foreground/15` and `aria-expanded:bg-gradient-foreground/15` lay white at 15% over the gradient. White text on that is 4.34:1 at the violet end, 4.29:1 at the middle and 3.98:1 at the blue end. These are the small `sm` labels "Log in" and "Products", the region code and the account name. The `aria-expanded` state lasts as long as the region or account menu is open. `contrast.ts` checks only solid token pairs, so overlay states are invisible to it.
**Why it matters**: AC-8 asks every text and control pair to meet 4.5:1, and WCAG 1.4.3 applies in every state except disabled. A future token change cannot be caught either.
**Suggested fix**: Darken instead of lighten on hover (for example `hover:bg-gradient-to` with a darker overlay, or `hover:brightness-90` as `cta` does), or use an underline and a ring as the hover cue. If an overlay stays, add a pre-blended hover token, or a computed overlay case, to `PAIRS`.
**Status**: fixed. The hover and open states use a darkening `bg-gradient-veil` (6.7 to 7.3:1) and the script checks the veil along the gradient (D-56).

### 🟡 The contrast script misses pairs the components really use, and D-47's claim about the alert is wrong, `apps/web/scripts/contrast.ts:25-46`, `apps/web/src/shared/ui/alert.tsx:12`
**Problem**: Some pairs in use are not in `PAIRS`:
- `muted-foreground` on `sidebar`: the admin nav group headings, `admin-layout.tsx:93,113`. Dark sidebar `#0f1f33` differs from `background`.
- `ring` on `secondary`: the brand link focus in `CustomerPanel`, which sits on `bg-secondary`.
- The destructive alert description `*:data-[slot=alert-description]:text-destructive/90` on `bg-card`. `alert.tsx` was not touched in this part, but D-47 says "the old tinted ... alert text (`text-destructive/90`) ... are solid or full strength now".

All three pass today (6.70 and 9.49, 4.71 and 4.72, 5.03 and 4.92 in light and dark).
**Why it matters**: D-43 sells the script as "a token change cannot skip the check". For these pairs it can. The alert pair is the one the log says was fixed.
**Suggested fix**: Add `text('muted-foreground', 'sidebar')` and `control('ring', 'secondary')`. Drop the `/90` in `alert.tsx` (so the existing `destructive` on `card` pair covers it), or correct D-47.
**Status**: fixed. Added `muted-foreground` on `sidebar`, `ring` on `secondary` and `primary` on `sidebar`; `alert.tsx` now uses full `destructive` text, covered by the `destructive` on `card` pair; D-47 corrected.

### 🟡 "Staff sign in" is hidden below 1024px, `apps/web/src/widgets/auth-shell/ui/staff-panel.tsx:28`
**Problem**: The headline is inside `hidden ... lg:flex`. On a phone or tablet the staff page shows the gradient band, the lock, "Staff only" and the h1 "Admin login", but not the "Staff sign in" wording. `admin-login.test.tsx` passes because jsdom ignores the Tailwind classes (`getByText` finds hidden text).
**Why it matters**: AC-17 lists "Staff sign in" wording as part of the staff look. Below `lg` it is missing.
**Suggested fix**: Show a short "Staff sign in" line in the always visible top row of `StaffPanel`, for example next to the brand or in place of the brand on small screens. Keep the large headline for `lg`.
**Status**: fixed. One headline element shows at every width (compact below `lg`), with a test (D-58).

### 🟡 DateTimeField's 23:59 default (D-50) is untested, and the test names say otherwise, `apps/web/src/shared/ui/date-time-field.test.tsx:23,31`
**Problem**: "ends the day when only a day is picked" starts from `2026-12-01T10:30` and asserts the time stays 10:30. "starts at 23:59 for a first pick and takes a typed time" starts from `2026-12-01T` and only asserts a typed `08:15`. No test picks a day from an empty value and checks `T23:59`, so the one behavior change of this part is unproven.
**Why it matters**: The test signal is configured, and this is new branching logic (`time || DEFAULT_TIME`, twice). A regression to an empty time, which made an expiry silently disappear with the old native input, would pass.
**Suggested fix**: Add a case with `initial=''`: pick a day and expect `value:YYYY-MM-DDT23:59`. Rename the two tests to say what they assert.
**Status**: fixed. Added the empty-value case that expects `T23:59`, a blur case and renamed the tests to what they assert.

### 🟡 The date part of the expiry field is never marked invalid or linked to its error, `apps/web/src/shared/ui/date-time-field.tsx:22-31`
**Problem**: `invalid` sets `aria-invalid` only on the time input. The `DatePicker` trigger, which the "Expires (optional)" label names, gets no `aria-invalid`. The `FieldError` ("Choose a time in the future.") is not referenced by `aria-describedby` on either control.
**Why it matters**: A screen reader user who moves back to the labelled control is not told it is in error (WCAG 3.3.1 and 1.3.1). The old single input carried `aria-invalid`.
**Suggested fix**: Pass `invalid` through to `DatePicker` (as `aria-invalid` on its trigger). Accept an `errorId` and put it in `aria-describedby` on both controls, alongside the value description the trigger already has.
**Status**: fixed. The date trigger is `aria-invalid` and both controls carry `aria-describedby` to the error (D-59).

### 🟡 A raw `<button>` remains in the data table header, `apps/web/src/shared/ui/data-table.tsx:79`
**Problem**: The sortable column header is a hand styled native `<button>`. D-51 converted the other raw buttons ("Try again") to `Button variant="link"` for AC-6, but missed this one, the last raw interactive element in `src`.
**Why it matters**: AC-6 says every interactive control is a shadcn component. The shadcn data table pattern itself uses `Button variant="ghost"` for sortable headers.
**Suggested fix**: Use `<Button type="button" variant="ghost" size="sm" className="-mx-1.5 ...">`, keeping the `onClick` and the content. The tests already find it by role.
**Status**: fixed. The sort header is `Button variant="ghost" size="sm"` (D-61).

### 🟡 On the checkout email step, the action to take is secondary and the only primary is disabled, `apps/web/src/pages/shop/checkout/ui/email-step.tsx:54`
**Problem**: Under D-46, Continue became `secondary` so that Place order (always rendered, `cta`) stays the one primary. Until an email is found, Place order is disabled at `opacity-50`. So the screen's dominant button cannot be used, and the step the shopper must take next looks secondary.
**Why it matters**: The spec's outcome is "the main action on every screen is obvious". Counting a disabled button as the screen's one primary meets the letter of AC-9 but not its purpose, on the most important path.
**Suggested fix**: Swap them by state. While no email is found, Continue is `default` and Place order is `secondary` or `outline` (still disabled). Once found, Continue goes away and Place order is `cta`. Log the refinement under D-46.
**Status**: fixed. Continue is the primary on the email step, Place order is `outline` until the email is found and then `cta`, with a test (D-46).

### 🟡 No test pins the time zone property the date filter must keep, `apps/web/src/shared/ui/date-picker.test.tsx`
**Problem**: AC-6 requires the date filter to keep "the time zone ... exactly as today". The code is right (`dayOf`/`textOf` build and read local days). But the tests run in whatever zone the machine has, and no test runs under a negative UTC offset, where a `new Date('YYYY-MM-DD')` regression would shift the day by one.
**Why it matters**: This is the subtle property of the AC, and a later "simplification" to `new Date(text)` or `toISOString().slice(0, 10)` would pass every current test in UTC or Europe.
**Suggested fix**: Add a test (or a small Vitest project) with `TZ=America/Los_Angeles` and also one with `TZ=Pacific/Kiritimati`, picking the 1st and the 31st of a month and asserting the URL text and the shown day.
**Status**: fixed. `date-picker-zones.test.tsx` runs the picker under Los Angeles, Kiritimati and Pago Pago (D-60).

## Nits
- ⚪ `eslint.config.mjs:59`, the selector matches only string literals: `type={'date'}` or `type={kind}` pass. Add a `JSXExpressionContainer > Literal` variant (and a fixture) if you want it airtight.
  **Status**: fixed. A second selector matches a string literal in an expression container, with a fixture; `type={variable}` stays a review matter (D-61).
- ⚪ `apps/web/src/shared/ui/date-picker.tsx:28`, "the same text a native date input gave" is a history reference in code. Say what the format is, not what it replaced.
  **Status**: fixed. The comment now says the format only.
- ⚪ `apps/web/src/shared/ui/date-time-field.tsx:4`, "ends at the end of that day": 23:59 leaves the last minute out. Say "23:59, the last minute of that day". Also a stray blank line inside the `<Input>` props at line 34.
  **Status**: fixed. The default is documented as 23:59, the last minute of the day, and the stray blank line is gone.
- ⚪ `apps/web/src/shared/ui/date-time-field.tsx:35`, an emptied time segment snaps straight back to 23:59 (`|| DEFAULT_TIME`), so a keyboard user cannot clear one segment and retype it.
  **Status**: fixed. A cleared time stays empty while typing and 23:59 comes back when the field loses focus (D-59).
- ⚪ `apps/web/src/shared/ui/date-picker.tsx:75-84`, in single mode without `required`, clicking the already selected day deselects it and silently clears the filter or the expiry. There is already a "Clear date" button, so pass `required`.
  **Status**: fixed. The calendar gets `required`; "Clear date" is the way to clear.
- ⚪ `apps/web/src/shared/ui/date-picker.tsx:75`, on open, Radix focuses the first focusable in the popover, which is the calendar's "previous month" button, not the day grid. Passing `autoFocus` to `Calendar` lands keyboard users on the selected day.
  **Status**: fixed. The calendar gets `autoFocus`, with a test.
- ⚪ `apps/web/src/shared/ui/calendar.tsx:12`, the label caption (D-49) means a date years back takes one click per month. The coupon test moved from 2020 to today for this reason, and `pickDate` caps at 60 months. Fine for now, but worth a year step if admins filter old orders.
  **Status**: fixed. The calendar footer has "Previous year" and "Next year" buttons, with a test.
- ⚪ `apps/web/src/shared/ui/collapsible.tsx:1`, `'use client'` means nothing in a Vite SPA, and the file uses the global `React` namespace without importing it, unlike its siblings.
  **Status**: fixed. `collapsible.tsx` lost `use client` and imports `React`.
- ⚪ `apps/web/src/widgets/admin-layout/ui/admin-layout.tsx:103`, the current page in the admin nav is shown only by `bg-secondary` on the sidebar, which is 1.2:1 in light. A left border or `font-semibold` would make the state visible without relying on a faint fill.
  **Status**: fixed. The current admin nav page gets `font-semibold` and a `primary` left border, and `primary` on `sidebar` is a checked pair (D-57).
- ⚪ `apps/web/src/shared/ui/field.tsx:98`, `has-data-checked:` is a no-op with the Radix checkbox (it sets `data-state`), the same issue D-51 fixed in `checkbox.tsx`. It is unused today.
  **Status**: fixed. The dead `has-data-checked:` classes are removed from `field.tsx`.

## Strengths
- The day conversion in `DatePicker` is correct by construction: local constructor in, local getters out, the same `YYYY-MM-DD` URL text, and `{ before }`/`{ after }` keep the native inclusive `min`/`max`. The server's zone and inclusive end are untouched.
- The contrast check is real: it parses `:root` and `.dark` from the one stylesheet, refuses a non hex token, and fails `pnpm test`. D-40 lifted the dark primary from the spec's `#8b80ff` to `#9a90ff` when the script found 4.04:1, which is exactly the point of the script.
- `chooseOption` and `pickDate` operate the new controls the way a person would, by label and role, so the existing assertions stayed meaningful. The ESLint rule ships with failing and passing fixtures, as the lint-tests convention asks.
- The staff login is a clean split (`StaffPanel`/`CustomerPanel`, `backLink: null`, `loggedNote`). The note is true: logins are audited with origin metadata.
- The decision log is thorough (D-40 to D-55). D-46's reading of the primary rule (row actions outline, which wins over the spec's "Approve refund" example, and Search as the primary on search-only lists) holds up against AC-9's own text.

## Test coverage
New tests: `OptionSelect` (pointer and keyboard), `DatePicker` (format, month edges, min/max, clear), `DateTimeField`, the contrast script, primary buttons on five screens, and the staff sign in. The existing list tests now drive the real Select and Calendar and still assert the `from`/`to`/filter URL params. Gaps: the 23:59 default is not asserted (see Minor), no test runs under a negative or extreme UTC offset, the primary count does not include `destructive` or the coupon detail and checkout screens, and the "Staff sign in" visibility cannot be checked in jsdom. AC-18 (headed Playwright run) and the `pnpm e2e` pass were not run in this review; the admin journey's change (opening the Category Select by label) looks right.
