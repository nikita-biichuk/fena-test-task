# 0009. Status colours so actions read differently

**Date**: 2026-12-07
**Status**: Accepted

## Summary

Today almost every control is navy (primary) or neutral grey. In a row of actions such as Edit, Suspend and More on the admin customers list, every button is the same outline button, so nothing tells you which one edits and which one is risky. This spec tells risky and approving actions apart with the status colours the app already has (yellow, red and green), and leaves every other button as it is.

## Outcome

You can tell actions apart at a glance: the main action is solid navy, Suspend is yellow, destructive actions are red, approving actions are green, and plain actions (Edit, More, Retry) stay neutral. No new colour is added.

## Acceptance criteria

- **AC-1**: three tinted button variants use the existing soft status tokens of the toasts, a soft fill with a deep ink and a faint border of the status colour: `warning-soft` (yellow), `destructive-soft` (red) and `success-soft` (green). Their text pairs are already checked by the contrast script in both themes. (`script`)
- **AC-2**: Suspend is `warning-soft`; Delete customer, Delete account, Reject refund, Expire coupon, Expire order now and Simulate refund failure are `destructive-soft`; Approve refund, Unsuspend and Simulate refund success are `success-soft`. Each of them has an icon, so colour is never the only cue. (`test` + `verify`)
- **AC-3**: on the admin customers list a row shows Edit and More neutral, Suspend yellow and Delete red, and a suspended account shows Unsuspend green. A web test asserts each variant. (`test`)
- **AC-4**: every other button keeps its variant; the one primary per screen rule and `primary-actions.test.tsx` still hold; no second hue is added and `secondary` stays neutral. (`test`)
- **AC-5**: information is coloured by meaning too, with the same soft status colours and no new hue: every stat card (admin dashboard, account Overview) leads with a tinted icon tile in its tone, order status labels on the dashboard carry a dot in their badge colour, coupon usage figures carry a dot, revenue shows paid in green and refunded in red, and in progress badges (refund approved and processing) and informational ones (product Allowed, template Edited) use a soft blue `info` badge. Skeletons keep the tile's place. (`test` + `verify`)
- **AC-6**: works in light and dark, no literal colours (lint), and every web and e2e test passes. (`script` + `test`)

## Constraints

- Colours only through theme tokens; the soft tokens become Tailwind colours in the `@theme` block of `index.css`.
- No layout, copy or behaviour changes.
- No new colour: `secondary` stays the neutral grey.
