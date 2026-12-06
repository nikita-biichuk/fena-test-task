# 0008 part 7. The engineer's theme, with navy as the action color

**Parent**: [spec.md](spec.md)

Added after the engineer saw the navy build: navy was on every surface (page, cards, header, muted text), so nothing stood out. The engineer supplied the theme to use: shadcn's neutral theme with a blue primary, where every blue becomes deep navy.

## The theme

Light (`:root`): background, card and popover `oklch(1 0 0)`; foreground, card and popover foreground `oklch(0.145 0 0)`; secondary `oklch(0.967 0.001 286.375)` with foreground `oklch(0.21 0.006 285.885)`; muted and accent `oklch(0.97 0 0)`; muted foreground `oklch(0.556 0 0)`; accent foreground `oklch(0.205 0 0)`; destructive `oklch(0.577 0.245 27.325)`; border and input `oklch(0.922 0 0)`; ring `oklch(0.708 0 0)`; chart 1 to 5 `oklch(0.87 0 0)`, `oklch(0.556 0 0)`, `oklch(0.439 0 0)`, `oklch(0.371 0 0)`, `oklch(0.269 0 0)`; radius `0.625rem`; sidebar `oklch(0.985 0 0)`, sidebar foreground `oklch(0.145 0 0)`, sidebar accent `oklch(0.97 0 0)` with foreground `oklch(0.205 0 0)`, sidebar border `oklch(0.922 0 0)`, sidebar ring `oklch(0.708 0 0)`.

Dark (`.dark`): background `oklch(0.145 0 0)`; foreground `oklch(0.985 0 0)`; card and popover `oklch(0.205 0 0)` with foreground `oklch(0.985 0 0)`; secondary `oklch(0.274 0.006 286.033)` with foreground `oklch(0.985 0 0)`; muted and accent `oklch(0.269 0 0)`; muted foreground `oklch(0.708 0 0)`; accent foreground `oklch(0.985 0 0)`; destructive `oklch(0.704 0.191 22.216)`; border `oklch(1 0 0 / 10%)`; input `oklch(1 0 0 / 15%)`; ring `oklch(0.556 0 0)`; charts as in light; sidebar `oklch(0.205 0 0)`, sidebar foreground `oklch(0.985 0 0)`, sidebar accent `oklch(0.269 0 0)` with foreground `oklch(0.985 0 0)`, sidebar border `oklch(1 0 0 / 10%)`, sidebar ring `oklch(0.556 0 0)`.

Navy in place of the theme's blues: primary and sidebar primary are exactly `#14273f` (`oklch(0.2697 0.0515 255.021)`) in both themes, as the engineer asked after seeing the build; primary foreground and sidebar primary foreground `oklch(0.97 0.014 254.604)` in both themes.

## Acceptance criteria

- **AC-27**: the web tokens are the theme above, value for value, written in `oklch` in the one stylesheet. The app's extra tokens (success, warning, their foregrounds, destructive foreground, primary hover) get neutral friendly values in the same style. Surfaces and text carry no navy tint. The shop and admin headers are a plain surface with a bottom border; the navy gradient header is gone. This supersedes the color values of AC-19. (`script` + `verify` in both themes)
- **AC-28**: navy shows only through the primary and sidebar primary tokens: primary buttons, links, selected and active states (the active nav item, the active tab, checked checkboxes, the selected page size), the brand mark, the staff login panel (keeps a navy gradient, the gradient's only remaining use) and the email header. Secondary actions are neutral (secondary, outline or ghost), no second hue. (`verify`)
- **AC-29**: the contrast script passes for every token pair in both themes, and the email theme still mirrors the light tokens (its drift test passes, converting `oklch` where needed). Where a value of the theme fails WCAG AA (for example the `oklch(0.708 0 0)` focus ring on white is under 3:1), the builder moves only that value, the least amount needed, keeps it neutral and logs it as a decision. The one primary button per screen rule (AC-9) still holds. (`script`)

## Left to the builder

The values of the app's extra tokens, any AA adjustment of a theme value, and how selected states show navy on each control.

## Same navy in dark

- **AC-41**: dark theme buttons use the same `#14273f` as light. A filled button with a text label needs no 3:1 against the page (WCAG 1.4.11 asks it only of what identifies a control or its state), so the contrast script drops the primary on page pair for button fills and keeps every text pair. In dark, anything that shows a state or a link with navy alone (link text, the active tab and nav markers, the unsaved changes dot, the selected page size, a checked control's box edge, decorative navy text) uses a light token instead, so it keeps 3:1 or 4.5:1; buttons and filled tiles with white content stay navy. (`script` + `verify`)

