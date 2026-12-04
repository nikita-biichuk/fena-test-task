import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { extractTemplateVariables } from '@fena-test-task/shared';

// Raw HTML in a template is never allowed, so an admin cannot inject markup or scripts.
const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: false });

const VARIABLE_PATTERN = /\{\{\s*([A-Za-z][A-Za-z0-9_]*)\s*\}\}/g;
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

/** A rendered email: what is stored on the outbox row and sent. */
export interface RenderedEmail {
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

/** The editable text of a template. */
export interface TemplateText {
  subject: string;
  bodyMarkdown: string;
}

/** Strips control characters (which could break an email header) and keeps newlines. */
function clean(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '');
}

/**
 * Makes a value inert inside Markdown: every ASCII punctuation character is backslash escaped,
 * so a value can never become a link, heading, list or emphasis. Line breaks are kept.
 */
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
  return text.replace(VARIABLE_PATTERN, (_match, name: string) => escape(variables[name] ?? ''));
}

/**
 * Renders a template once. Every value is escaped: in the subject only line breaks are
 * flattened, in the HTML every value is Markdown escaped, rendered with raw HTML off, then
 * sanitised. The plain text part is derived from the sanitised HTML.
 */
export function renderEmail(
  template: TemplateText,
  variables: Record<string, string>,
): RenderedEmail {
  const subject = substitute(template.subject, variables, (v) =>
    clean(v).replace(/\s+/g, ' ').trim(),
  ).trim();
  const source = substitute(template.bodyMarkdown, variables, escapeMarkdownValue);
  const bodyHtml = sanitizeHtml(markdown.render(source), SANITIZE_OPTIONS);
  return { subject, bodyHtml, bodyText: htmlToText(bodyHtml) };
}

/** Variable names a template uses that are not in the given list. */
export function undeclaredVariables(template: TemplateText, declared: readonly string[]): string[] {
  const used = [
    ...extractTemplateVariables(template.subject),
    ...extractTemplateVariables(template.bodyMarkdown),
  ];
  return [...new Set(used)].filter((name) => !declared.includes(name));
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

function htmlToText(html: string): string {
  const withLinks = html.replace(
    /<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs,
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
