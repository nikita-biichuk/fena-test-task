import { EMAIL_BRAND_NAME, EMAIL_FONT_STACK, EMAIL_THEME as theme } from './email-theme';

const MONO = 'font-family:Menlo,Consolas,monospace;font-size:14px;';

const BODY_STYLES = {
  p: `margin:0 0 16px;font-size:16px;line-height:1.6;color:${theme.text};`,
  h1: `margin:0 0 16px;font-size:24px;line-height:1.3;color:${theme.text};`,
  h2: `margin:24px 0 12px;font-size:20px;line-height:1.3;color:${theme.text};`,
  h3: `margin:20px 0 8px;font-size:17px;line-height:1.3;color:${theme.text};`,
  ul: `margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.6;color:${theme.text};`,
  ol: `margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.6;color:${theme.text};`,
  li: 'margin:0 0 4px;',
  blockquote: `margin:0 0 16px;padding:4px 0 4px 16px;border-left:3px solid ${theme.border};color:${theme.mutedText};`,
  code: `padding:1px 5px;border-radius:4px;background:${theme.surface};${MONO}`,
  pre: `margin:0 0 16px;padding:12px;border-radius:8px;background:${theme.surface};${MONO}white-space:pre-wrap;`,
  strong: 'font-weight:700;',
  em: 'font-style:italic;',
} as const;

type StyledTag = keyof typeof BODY_STYLES;

const LINK_STYLE = `color:${theme.primary};text-decoration:underline;`;
const RULE = `<hr style="margin:24px 0;border:0;border-top:1px solid ${theme.border};" />`;

// The fill sits on the cell, which is the only part Outlook paints; its own padding comes from
// `mso-padding-alt`, since Outlook ignores the padding of the link. Other clients pad the link.
const BUTTON_CELL_STYLE = `border-radius:8px;padding:0;mso-padding-alt:12px 24px;background-color:${theme.primary};`;
const BUTTON_LINK_STYLE = `display:inline-block;padding:12px 24px;color:${theme.primaryText};font-size:16px;font-weight:600;line-height:1.2;text-decoration:none;`;

/** A paragraph that holds only a link is a call to action; any other link stays a link. */
const LINK_ONLY_PARAGRAPH = /<p>(<a [^>]*>)((?:(?!<\/a>)[\s\S])*)<\/a><\/p>/g;

const button = (openTag: string, label: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr><td align="center" bgcolor="${theme.primary}" style="${BUTTON_CELL_STYLE}">${openTag.replace('<a ', `<a style="${BUTTON_LINK_STYLE}" `)}${label}</a></td></tr></table>`;

/** Quoted text is muted, so a paragraph inside a quote takes the quote color, not the body color. */
const mutedInQuote = (style: string): string => style.replaceAll(theme.text, theme.mutedText);

/** Styles each tag by what it sits in: a code block keeps one background, a quote one text color. */
function styleTags(html: string): string {
  let quotes = 0;
  let blocks = 0;
  return html.replace(
    /<(\/?)(p|h1|h2|h3|ul|ol|li|blockquote|code|pre|strong|em)>/g,
    (match, closing: string, tag: StyledTag) => {
      if (closing) {
        if (tag === 'blockquote') quotes = Math.max(0, quotes - 1);
        if (tag === 'pre') blocks = Math.max(0, blocks - 1);
        return match;
      }
      const style = tag === 'code' && blocks > 0 ? MONO : BODY_STYLES[tag];
      const inQuote = quotes > 0 && tag !== 'blockquote';
      if (tag === 'blockquote') quotes++;
      if (tag === 'pre') blocks++;
      return `<${tag} style="${inQuote ? mutedInQuote(style) : style}">`;
    },
  );
}

/**
 * Adds inline styles to the sanitised body. It holds only the allowed tags, and sanitize-html
 * escapes `<`, `>` and `"` inside text and attribute values, so the patterns below see attribute
 * content only as escaped text; the layout tests pin that.
 */
function styleBody(sanitisedHtml: string): string {
  return styleTags(
    sanitisedHtml.replace(LINK_ONLY_PARAGRAPH, (_match, openTag: string, label: string) =>
      button(openTag, label),
    ),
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
  /** Shown in the footer as a `mailto:` link; escaped here. */
  supportEmail: string;
}

/** Wraps a sanitised body in the one email layout: navy header, white card, quiet footer. */
export function wrapInEmailLayout({ title, contentHtml, supportEmail }: EmailLayoutInput): string {
  const font = `font-family:${EMAIL_FONT_STACK};`;
  const header = `<tr><td bgcolor="${theme.primary}" style="padding:24px 32px;border-radius:12px 12px 0 0;background-color:${theme.primary};${font}"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="36" height="36" align="center" bgcolor="${theme.primaryHover}" style="width:36px;height:36px;border-radius:8px;color:${theme.primaryText};font-size:18px;font-weight:700;${font}">F</td><td style="padding-left:12px;color:${theme.primaryText};font-size:18px;font-weight:700;${font}">${EMAIL_BRAND_NAME}</td></tr></table></td></tr>`;
  const card = `<tr><td bgcolor="${theme.card}" style="padding:32px;background-color:${theme.card};border:1px solid ${theme.border};border-top:0;${font}">${styleBody(contentHtml)}</td></tr>`;
  const footer = `<tr><td style="padding:20px 32px;color:${theme.mutedText};font-size:13px;line-height:1.5;${font}">Sent by ${EMAIL_BRAND_NAME}. Need help? Email <a href="mailto:${escapeHtml(supportEmail)}" style="${LINK_STYLE}">${escapeHtml(supportEmail)}</a> or reply to this email.</td></tr>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background-color:${theme.page};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${theme.page}" style="background-color:${theme.page};"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">${header}${card}${footer}</table></td></tr></table></body></html>`;
}
