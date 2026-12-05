/**
 * The colors of every email, mirroring the light tokens of `apps/web/src/app/styles/index.css`.
 * Email clients have no CSS variables, so the values are written here once; a test fails when
 * they drift from the stylesheet.
 */
export const EMAIL_THEME = {
  page: '#f1f4f9',
  card: '#ffffff',
  text: '#14273f',
  mutedText: '#46586f',
  border: '#d1dae7',
  surface: '#e7ecf4',
  primary: '#14273f',
  primaryText: '#ffffff',
  gradientFrom: '#14273f',
  gradientTo: '#1d4ed8',
  gradientText: '#ffffff',
} as const;

/** The shop name shown in the header and the footer of every email. */
export const EMAIL_BRAND_NAME = 'Fena Test Task';

/** Email clients lack the web fonts, so the stack falls back to what every system has. */
export const EMAIL_FONT_STACK = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
