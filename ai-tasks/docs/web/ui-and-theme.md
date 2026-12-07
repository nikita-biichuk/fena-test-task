# UI, theme and accessibility (web)

## Theme tokens

- All colours are CSS variables in `src/app/styles/index.css`, light and dark, exposed to Tailwind in the `@theme` block (`bg-primary`, `text-muted-foreground`, `bg-success-soft`, ...).
- No literal colours and no palette classes (`bg-blue-500`): lint enforced.
- Palette: shadcn neutral plus navy only where the theme has a blue (`--primary`, `#14273f`). Status colours: `success` (green), `warning` (yellow), `destructive` (red), `info` (navy tint), each with a `-soft` fill and `-soft-foreground` ink.
- Themes: light, dark, system (default), stored as `fena-test-task.theme` in `localStorage`, applied as the `dark` class on `<html>` before first paint.
- `scripts/contrast.ts` lists every token pair a component uses and fails the web tests below WCAG AA (text 4.5:1, borders and focus rings 3:1). A new token or pairing goes in that list.

## Buttons

- One primary (solid navy `default`) per screen; a dialog is its own screen. `primary-actions.test.tsx` enforces it.
- Others: `secondary`, `outline`, `ghost`; a selected filter is `variant="selected"`.
- Risky or approving actions use tinted status variants with an icon (colour is never the only cue): `warning-soft` (Suspend), `destructive-soft` (Delete, Reject, Expire, Simulate failure), `success-soft` (Approve, Unsuspend, Simulate success).
- Every destructive action asks first in `ConfirmDialog` (`role="alertdialog"`, Cancel focused first).

## Information colours

Stat cards lead with an `IconTile` in their tone; status labels carry a `StatusDot` (`shared/ui/status-tone.tsx`); order statuses map to tones in `entities/order/config/labels.ts` (`ORDER_STATUS_TONES`). Numbers stay in the normal text colour.

## Shared components (`shared/ui/`)

shadcn components (copied into the repo, editable) plus compositions: `data-table` (TanStack Table, server side sort), `pagination` (the one pager: rows per page, First/Previous/Next/Last), `option-select`, `date-picker`, `date-time-field`, `confirm-dialog`, `skeleton-shapes`, `load-error-alert`, `text-link`, `status-tone`, `command` and `popover` (combobox), `tooltip`, `sheet`.

- No raw `<select>` and no native date inputs (lint enforced).
- The shadcn CLI may add a stray `cn` package and rewrite imports; use `@/shared/lib/utils`, remove the package, review the diff.

## Accessibility (WCAG AA)

- Every control labelled; visible focus; full keyboard use.
- Scrollable tables are named, focusable regions; a table can stack as cards on a phone (`stackOnPhone`).
- Tap targets at least 24 px.
- Loading regions use `aria-busy` through `LoadingRegion`, never hand written.
