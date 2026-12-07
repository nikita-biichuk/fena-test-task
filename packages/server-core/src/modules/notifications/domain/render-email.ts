import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { replaceTemplateVariables } from '@fena-test-task/shared';
import { wrapInEmailLayout } from './email-layout';

// Raw HTML in a template is never allowed, so an admin cannot inject markup or scripts.
const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: false });

// Everything that ever reaches an email is sanitised again after rendering, as a second layer.
const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'em',
    'a',
    'ul',
    'ol',
    'li',
    'h1',
    'h2',
    'h3',
    'blockquote',
    'code',
    'pre',
    'hr',
  ],
  allowedAttributes: { a: ['href', 'title', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }) },
};

export interface RenderedEmail {
  subject: string;
  /** The whole email document: the branded layout around the sanitised body. */
  bodyHtml: string;
  bodyText: string;
}

/** An email before the layout: the sanitised body alone. */
export interface RenderedEmailBody {
  subject: string;
  contentHtml: string;
  bodyText: string;
}

interface TemplateText {
  subject: string;
  bodyMarkdown: string;
}

/** Control characters could break an email header. */
function clean(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '');
}

/** Backslash escapes ASCII punctuation so a value never becomes Markdown; line breaks stay. */
export function escapeMarkdownValue(value: string): string {
  return clean(value)
    .replace(/^[ \t]+/gm, '')
    .replace(/[!-/:-@[-`{-~]/g, '\\$&')
    .replace(/\n/g, '\\\n');
}

function substitute(
  text: string,
  variables: Record<string, string>,
  escape: (v: string) => string,
): string {
  // One pass: a value that contains `{{other}}` is never expanded again.
  return replaceTemplateVariables(text, (name) => escape(variables[name] ?? ''));
}

/** Renders the subject and the sanitised body with escaped values; the text part comes from the body. */
export function renderEmailBody(
  template: TemplateText,
  variables: Record<string, string>,
): RenderedEmailBody {
  const subject = substitute(template.subject, variables, (v) =>
    clean(v).replace(/\s+/g, ' ').trim(),
  ).trim();
  const source = substitute(template.bodyMarkdown, variables, escapeMarkdownValue);
  const contentHtml = sanitizeHtml(markdown.render(source), SANITIZE_OPTIONS);
  return { subject, contentHtml, bodyText: htmlToText(contentHtml) };
}

/**
 * Renders an email: the escaped, sanitised body inside the one branded layout, with the support
 * address in the footer of both parts. The address is the setting as it is now; it is added after
 * the stored variables, so a row never carries it.
 */
export function renderEmail(
  template: TemplateText,
  variables: Record<string, string>,
  supportEmail: string,
): RenderedEmail {
  const { subject, contentHtml, bodyText } = renderEmailBody(template, {
    ...variables,
    supportEmail,
  });
  return {
    subject,
    bodyHtml: wrapInEmailLayout({ title: subject, contentHtml, supportEmail }),
    bodyText: `${bodyText}\n\n--\nNeed help? Email ${supportEmail} or reply to this email.`,
  };
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

function htmlToText(html: string): string {
  // `href` is always the first attribute here, so a title that mentions `href=` cannot be read as one.
  const withLinks = html.replace(
    /<a href="([^"]*)"[^>]*>(.*?)<\/a>/gs,
    (_m, href: string, text: string) => (text === href ? href : `${text} (${href})`),
  );
  const spaced = withLinks
    .replace(/<br\s*\/?>\n?/g, '\n')
    .replace(/<li>/g, '- ')
    .replace(/<\/(p|li|h[1-6]|blockquote|pre|ul|ol)>/g, '\n\n');
  const stripped = sanitizeHtml(spaced, { allowedTags: [], allowedAttributes: {} });
  return stripped
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
