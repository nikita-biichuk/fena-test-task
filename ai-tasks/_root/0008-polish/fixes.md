# 0008 part 1. Verify fixes

**Parent**: [spec.md](spec.md)

## Acceptance criteria

- **AC-12**: money in emails shows its currency next to the amount (for example `Discount: £34.80 (coupon WELCOME10)`). Every money variable of every email type (`subtotal`, `discount`, `vat`, `total`, the order lines, the refund `amount`) carries `formatMoney` output from `@fena-test-task/shared`. `currency` stays an allowed variable but is no longer required. A new migration rewrites a stored template only where its subject and body still equal the old default (the pattern of spec 0005), so a template an admin edited is left as it is. (`test`: a rendered confirmation and refund email, an edited template untouched by the migration)
- **AC-13**: the template preview counts against the general read limit, not the write limit. Test: more than 60 previews in one minute from one admin get no 429, and Save still counts as a write. The preview still shows the server's own rendering (markdown-it and sanitize-html), so it matches what is sent. (`test`)
- **AC-14**: the browser console shows no React Router "No HydrateFallback element provided" warning on any page. (`verify`, plus a web test if the router setup allows it)
- **AC-15**: `pnpm install` on a fresh clone prints no "Ignored build scripts" notice: packages that need a build script are in `onlyBuiltDependencies`, the rest in `ignoredBuiltDependencies`. (`script`)

## Left to the builder

How the preview is classed as a read (a decorator, a method list in the guard), and the HydrateFallback fix (a fallback element or a router option).
