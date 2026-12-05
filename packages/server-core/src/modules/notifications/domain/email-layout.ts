import { EMAIL_BRAND_NAME, EMAIL_FONT_STACK, EMAIL_THEME as theme } from './email-theme';

const BODY_STYLES = {
  p: `margin:0 0 16px;font-size:16px;line-height:1.6;color:${theme.text};`,
  h1: `margin:0 0 16px;font-size:24px;line-height:1.3;color:${theme.text};`,
  h2: `margin:24px 0 12px;font-size:20px;line-height:1.3;color:${theme.text};`,
  h3: `margin:20px 0 8px;font-size:17px;line-height:1.3;color:${theme.text};`,
  ul: `margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.6;color:${theme.text};`,
  ol: `margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.6;color:${theme.text};`,
  li: 'margin:0 0 4px;',
  blockquote: `margin:0 0 16px;padding:4px 0 4px 16px;border-left:3px solid ${theme.border};color:${theme.mutedText};`,
  code: `padding:1px 5px;border-radius:4px;background:${theme.surface};font-family:Menlo,Consolas,monospace;font-size:14px;`,
  pre: `margin:0 0 16px;padding:12px;border-radius:8px;background:${theme.surface};font-family:Menlo,Consolas,monospace;font-size:14px;white-space:pre-wrap;`,
  strong: 'font-weight:700;',
  em: 'font-style:italic;',
} as const;

const LINK_STYLE = `color:${theme.primary};text-decoration:underline;`;
const RULE = `<hr style="margin:24px 0;border:0;border-top:1px solid ${theme.border};" />`;

const BUTTON_LINK_STYLE = `display:inline-block;padding:12px 24px;border-radius:8px;background:${theme.primary};color:${theme.primaryText};font-size:16px;font-weight:600;line-height:1.2;text-decoration:none;`;

/** A paragraph that holds only a link is a call to action; any other link stays a link. */
const LINK_ONLY_PARAGRAPH = /<p>(<a [^>]*>)((?:(?!<\/a>)[\s\S])*)<\/a><\/p>/g;

const button = (openTag: string, label: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr><td bgcolor="${theme.primary}" style="border-radius:8px;">${openTag.replace('<a ', `<a style="${BUTTON_LINK_STYLE}" `)}${label}</a></td></tr></table>`;

/** Adds inline styles to the sanitised body, which only ever holds tags without attributes. */
function styleBody(sanitisedHtml: string): string {
  return sanitisedHtml
    .replace(LINK_ONLY_PARAGRAPH, (_match, openTag: string, label: string) =>
      button(openTag, label),
    )
    .replace(
      /<(p|h1|h2|h3|ul|ol|li|blockquote|code|pre|strong|em)>/g,
      (_match, tag: keyof typeof BODY_STYLES) => `<${tag} style="${BODY_STYLES[tag]}">`,
    )
    .replace(/<a href=/g, `<a style="${LINK_STYLE}" href=`)
    .replace(/<hr \/>/g, RULE);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface EmailLayoutInput {
  /** Becomes the document title; escaped here. */
  title: string;
  /** The sanitised body, the only markup that did not come from this file. */
  contentHtml: string;
}

/** Wraps a sanitised body in the one email layout: navy header, white card, quiet footer. */
export function wrapInEmailLayout({ title, contentHtml }: EmailLayoutInput): string {
  const font = `font-family:${EMAIL_FONT_STACK};`;
  const header = `<tr><td bgcolor="${theme.gradientFrom}" style="padding:24px 32px;border-radius:12px 12px 0 0;background-color:${theme.gradientFrom};background-image:linear-gradient(135deg,${theme.gradientFrom},${theme.gradientTo});${font}"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="36" height="36" align="center" bgcolor="${theme.gradientTo}" style="width:36px;height:36px;border-radius:8px;color:${theme.gradientText};font-size:18px;font-weight:700;${font}">F</td><td style="padding-left:12px;color:${theme.gradientText};font-size:18px;font-weight:700;${font}">${EMAIL_BRAND_NAME}</td></tr></table></td></tr>`;
  const card = `<tr><td bgcolor="${theme.card}" style="padding:32px;background-color:${theme.card};border:1px solid ${theme.border};border-top:0;${font}">${styleBody(contentHtml)}</td></tr>`;
  const footer = `<tr><td style="padding:20px 32px;color:${theme.mutedText};font-size:13px;line-height:1.5;${font}">Sent by ${EMAIL_BRAND_NAME}. This is an automated message.</td></tr>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background-color:${theme.page};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${theme.page}" style="background-color:${theme.page};"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">${header}${card}${footer}</table></td></tr></table></body></html>`;
}
