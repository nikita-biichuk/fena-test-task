# Review, feat/polish-2 (part 7, commit 3f2520e), 2026-12-06

**Reviewed by**: Opus 5.5 (author on Sonnet)
**Scope**: 23 files, branch vs main (only 3f2520e, after the spec commit 883886b)
**Verdict**: Changes requested

## Summary
The commit swaps the navy tinted palette for the engineer's shadcn neutral theme in `oklch`, teaches the contrast script and the email drift test to read `oklch` and translucent values, drops the `cta`, `inverse` and `inverse-outline` variants and the veil, flattens the shop header and the email header, and logs every AA move (D-110 to D-119). The token values match the spec value for value apart from the logged moves, and each of D-110 to D-113 holds up: every one is needed for a pair the app really draws and is the least lightness step that passes. One real regression: the dark navy is now 2.56:1 on `--muted`, which is where the settings tab "unsaved changes" dot sits, and the `primary on muted` pair that would have caught it was taken out of the script without a log entry. The rest is fidelity (the navy is the approximate `oklch`, not the engineer's `#14273f`), AC-28 coverage of the active nav item, and a few decorative navy tiles outside the AC-28 list.

## Major
### 🟠 Dark unsaved changes dot is 2.56:1, and the pair that checked it was removed, `apps/web/src/pages/admin/settings/ui/settings-tabs.tsx:73`, `apps/web/scripts/contrast.ts:70`
**Status**: fixed (the dot is `dark:bg-foreground`, the script checks `foreground` on muted in dark and `primary` on muted in light, logged as D-122 and D-123)
**Problem**: The settings tab marker is a `size-2` `bg-primary` dot inside a `TabsTrigger`. When it marks a tab that is not open, the trigger is transparent over the `TabsList`'s `bg-muted`, so in dark it is `oklch(0.505 0.09 258)` on `oklch(0.269 0 0)`: 2.56:1. Before this commit the script had `control('primary', 'background', 'card', 'sidebar', 'muted')`; the new list drops `muted` (and moves `sidebar` to `sidebar-primary`), and D-116 says the primary is a control pair "on the page, card, popover and sidebar" without saying `muted` was dropped or why.
**Why it matters**: The dot is the only visual cue that another tab holds unsaved changes (the `aria-label` covers screen readers, not sighted users), so it is state information under WCAG 1.4.11 and needs 3:1. That breaks AC-8 and the root rule "UI meets WCAG AA", and AC-29's "the contrast script passes for every token pair" passes only because the real pair left the list. It is a regression: the old dark primary `#a5c4ff` was far above 3:1 on the old muted.
**Suggested fix**: Fix it at the dot, not by lifting the whole dark primary (that needs `0.54`, 3.00:1 on muted, and drops the button text to 4.64:1). For example, give the dot a `ring-2 ring-background` (navy against the page color is 3.35:1) or `dark:bg-foreground`. Then put `primary on muted` back in `PAIRS` (or add a pair that names the dot's real neighbor) and log the decision. The active default tab's `border-primary` also touches `muted` on its outer edge, but its inner neighbor `card` is 3.03:1, so it passes.

## Minor
### 🟡 The navy is the spec's approximate `oklch`, not the engineer's `#14273f`, `apps/web/src/app/styles/index.css:81`
**Status**: fixed (D-120: exact `oklch(0.2697 0.0515 255.021)`, the email hex and every test, the AGENTS.md line, D-118 and D-119; the hover moved to the same hue)
**Problem**: `--primary`, `--sidebar-primary` and `--gradient-from` are `oklch(0.274 0.051 255.5)`, which converts to `#162840`. The engineer's color is `#14273f` (spec.md decisions: "the engineer picked the navy (#14273f)"; palette.md: "`#14273f` (about `oklch(0.274 0.051 255.5)`)"). The hex is the value and the `oklch` is the "about". D-119 has it backwards ("a rounding step from the spec's approximate `#14273f`"). The exact value is `oklch(0.2697 0.0515 255.021)`, and the script's own converter turns it into `#14273f`.
**Why it matters**: The difference cannot be seen (1.014:1, L 0.004), but AC-27 asks for the theme value for value, and the emails now send `#162840` where every email sent before used `#14273f`. Using the exact value costs nothing and every pair still passes (foreground on it is 13.87:1).
**Suggested fix**: Use `oklch(0.2697 0.0515 255.021)` for the three tokens, and update `EMAIL_THEME.primary` to `#14273f`, the `#162840` expectations in `email-layout.test.ts`, `render-email.test.ts` and `contrast.test.ts`, the `apps/web/AGENTS.md` palette line, and D-118 and D-119. Decide whether the gradient's start and the light `--primary-hover` (`0.34 0.055 255.5`) should move to the same hue `255.02`.

### 🟡 The active shop nav item shows no navy, `apps/web/src/widgets/storefront-layout/ui/storefront-layout.tsx:28`
**Status**: fixed (D-127: a navy bottom border on the active link)
**Problem**: AC-28 lists "the active nav item" as a place where navy shows, and "Left to the builder" leaves only how. The header "Products" link marks the current page with `bg-secondary` and `font-semibold` alone: 1.10:1 against the white header in light and 1.33:1 in dark, with no navy. D-117 says this is "like the admin nav", but the admin nav also has `aria-[current=page]:border-l-primary` (`admin-layout.tsx:98`).
**Why it matters**: AC-28 is not met for the shop header, and the current page is barely visible there. The two navs also differ while the log says they match.
**Suggested fix**: Give the shop link a navy current state (for example a `border-b-2 border-primary` or an `after:` underline, matching the line tab), or have the engineer drop "the active nav item" for the shop and fix the wording of D-117.

### 🟡 Navy icon tiles outside the AC-28 list, not logged, `apps/web/src/shared/ui/state-panel.tsx:38`
**Status**: fixed (D-126: the tiles are neutral)
**Problem**: AC-28 says navy shows *only* through primary buttons, links, selected and active states, the brand mark, the staff panel and the email header. These still paint a `bg-primary` tile: `StatePanel` (default `tone="primary"`, so the 404 page and every empty state that uses it, about nine), the customer login `PanelPoints` (`customer-panel.tsx:25`) and the lock tile on the admin login form (`login-page.tsx:30`). They are like the brand mark, but they are not the brand mark, and no decision covers them.
**Why it matters**: The engineer started part 7 because navy was everywhere and nothing stood out. A navy tile in an empty state now competes with that screen's one navy primary button (AC-9's intent). Under the review guide, an unlogged choice that crosses the AC's "only" is a finding.
**Suggested fix**: Make the default `StatePanel` tone neutral (for example `bg-secondary text-secondary-foreground`) and do the same for the customer panel points, or keep them and log a decision that decorative icon tiles count as brand marks.

### 🟡 The dark 404 numeral is `text-primary` at 3.35:1 and is not in the script, `apps/web/src/shared/ui/state-panel.tsx:92`
**Status**: fixed (`dark:text-foreground`, D-123)
**Problem**: The "404" eyebrow is `text-6xl text-primary` on `--background`. In dark that is the lifted navy at 3.35:1. D-116 says `text-primary` is light only and that links take `dark:text-foreground`, and `apps/web/AGENTS.md` (edited in this commit) says "large text is held to 4.5 as well, since every pair passes it". This text is neither covered nor true.
**Why it matters**: It is not a WCAG failure: the text is large (3:1 applies) and `aria-hidden`. But it breaks the project's own stated rule, the script does not see it, and a dim navy "404" on near black is the kind of low contrast navy the engineer rejected. Before this commit it was `#a5c4ff`, which was bright.
**Suggested fix**: Add `dark:text-foreground` like the link variants, or add the pair to the script as large text and correct the AGENTS.md sentence.

## Nits
- ⚪ `apps/web/src/app/styles/index.css:97` (D-111): light `--input` at `0.658` is set by `input on sidebar` (3.02:1), but no text field, select or checkbox sits on the sidebar. Against white the least value is `0.665` (3.03:1). The difference is invisible, so take this only if you want D-111 to say which pair set the value.
  **Status**: fixed (D-124: `0.665`, set by the page, card and popover)
- ⚪ `apps/web/src/shared/ui/button.tsx:12`, `badge.tsx:16`, `toggle.tsx:12`, `state-panel.tsx:13`, `skeleton-shapes.tsx:34` (D-111 side effect): outline buttons, outline badges, the outline toggle, the dashed empty panel and the table skeleton header (`bg-input/30`) all take `--input`, so they now get the mid grey `0.658` line in place of the theme's soft `0.922`. WCAG 1.4.11 does not ask for that on a button or badge, because its text identifies it. This is the engineer's call: accept it, or move those five to `border-border` and keep `--input` for real fields.
  **Status**: fixed (D-124: back to `border-border`, the date trigger keeps `border-input`)
- ⚪ `apps/web/src/app/styles/index.css:112` (D-110): `--sidebar-ring` was moved along with `--ring`, but no component uses `ring-sidebar-ring` (and none uses `sidebar-primary` or `sidebar-accent`), so that one move was not needed for any drawn pair. It is harmless and symmetrical; mention it in D-110 or keep the theme value.
  **Status**: fixed (D-125: the theme value)
- ⚪ `apps/web/AGENTS.md` palette line: "the active tab (an underline)". Every `Tabs` in the app uses the default variant, which shows a navy border; the line variant is never used.
  **Status**: fixed (D-128)
- ⚪ `docs/initial-decisions.md:108`: "The palette is deep navy" is now stale (neutral theme with navy as the action color). Leave it for /sync.
  **Status**: fixed (D-128)
- ⚪ `packages/server-core/src/modules/notifications/domain/email-layout.test.ts:474`: the `oklch` to hex conversion is a copy of `contrast.ts`'s. It is logged (D-119) and there is no shared place a server test and a web script can both import, so it is fine; a one line note naming the twin would help the next edit keep both in step.
  **Status**: fixed (D-128: the comment names `oklchToChannels` in `contrast.ts`)

## Strengths
- Each AA move holds up against WCAG and is the least step. D-110: the ring needs 3:1 under 1.4.11 (a focus indicator is a state), and it sits on `secondary` (the customer panel, and `focus-visible:border-ring` next to a secondary fill); 0.65 gives 2.94:1, so 0.645 is the least. D-111: the fields are `bg-background` on the same surface, so the border is the only boundary of a text field or checkbox, and 1.26:1 fails 1.4.11. D-112: `muted-foreground` really sits on `muted` (the inactive tab text in `TabsList`), and destructive text sits on `muted` (Expire coupon's hover); 0.548 and 0.57 fail after 8 bit rounding, so 0.546 and 0.567 are the least. D-113: a text button's fill needs no 3:1 against the page, but the checked checkbox, the active tab border and the selected filter border carry the state in navy alone on `card`; the spec's 0.48 is 2.73:1 there, and 0.505 gives 3.03:1.
- The contrast script's `oklch` parser composites translucent tokens over the surface they sit on (in sRGB, as browsers do), with tests that fail a value that is too faint. The email drift test went from `toMatchObject` to `toEqual`, so a removed or added email color can no longer slip through.

## Test coverage
`contrast.test.ts` covers `oklch` parsing (alpha, percentages, rejection) and compositing, and the full pair check passes. The email drift test converts and compares every `EMAIL_THEME` key. `primary-actions.test.tsx` was updated for the removed `cta` variant, and AC-9 holds on the changed screens: cart (Go to checkout), checkout (Continue or Place order), the order page (Pay (success), with Pay (fail) as `outline`), and the shop header (all `ghost` and `outline`). The gap is in the pair list, not the tests: removing `primary on muted` left the settings tab dot unchecked (see Major). Nothing tests that the light primary is the engineer's `#14273f`; the `parseColor` assertion pins `#162840` instead.
