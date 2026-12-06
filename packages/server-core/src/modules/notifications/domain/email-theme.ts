// Email clients have no CSS variables and no `oklch`, so the values are written here once as hex,
// converted from the light tokens of `apps/web/src/app/styles/index.css`; `apps/web/scripts/contrast.test.ts` fails on drift.
/** The colors of every email. */
export const EMAIL_THEME = {
  page: '#f5f5f5',
  card: '#ffffff',
  text: '#0a0a0a',
  mutedText: '#707070',
  border: '#e5e5e5',
  surface: '#f5f5f5',
  primary: '#14273f',
  primaryHover: '#243954',
  primaryText: '#eff6ff',
} as const;

/** The shop name shown in the header and the footer of every email. */
export const EMAIL_BRAND_NAME = 'Fena Test Task';

/** Email clients lack the web fonts, so the stack falls back to what every system has. */
export const EMAIL_FONT_STACK = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
