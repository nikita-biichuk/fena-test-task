import { describe, expect, it } from 'vitest';
import { wrapInEmailLayout } from './email-layout';
import { EMAIL_BRAND_NAME, EMAIL_THEME } from './email-theme';

const SUPPORT = 'support@shop.test';

describe('wrapInEmailLayout', () => {
  const html = wrapInEmailLayout({
    title: 'Subject',
    contentHtml: '<p>Body</p>',
    supportEmail: SUPPORT,
  });

  it('is one table based document with the brand, the card and a footer', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain(`>${EMAIL_BRAND_NAME}</td>`);
    expect(html).toContain('<p style="');
    expect(html).toContain('Sent by Fena Test Task');
    expect(html).not.toMatch(/<(script|style|link|img)[\s>]/i);
  });

  it('takes every color from the email theme', () => {
    const colors = new Set(html.match(/#[0-9a-f]{6}\b/gi)?.map((color) => color.toLowerCase()));
    expect(colors.size).toBeGreaterThan(4);
    for (const color of colors) {
      expect(Object.values(EMAIL_THEME)).toContain(color);
    }
  });

  it('pads a button on its cell, which is the part Outlook paints', () => {
    const button = wrapInEmailLayout({
      title: 'Subject',
      supportEmail: SUPPORT,
      contentHtml: '<p><a href="https://a.test" rel="noopener noreferrer">Go</a></p>',
    });
    expect(button).toMatch(
      /<td align="center" bgcolor="#14273f" style="[^"]*mso-padding-alt:12px 24px;[^"]*background-color:#14273f;?[^"]*"><a style="[^"]*padding:12px 24px/,
    );
  });

  it('gives a code block one background and a quoted paragraph the quote color', () => {
    const body = wrapInEmailLayout({
      title: 'Subject',
      supportEmail: SUPPORT,
      contentHtml:
        '<pre><code>one\n</code></pre><blockquote><p>said</p><blockquote><p>deep</p></blockquote></blockquote><p>after</p>',
    });
    const code = /<code style="([^"]*)">one/.exec(body)?.[1] ?? '';
    expect(code).not.toContain('background');
    expect(code).not.toContain('padding');
    for (const word of ['said', 'deep']) {
      expect(body).toContain(`color:${EMAIL_THEME.mutedText};">${word}</p>`);
    }
    expect(body).toContain(`color:${EMAIL_THEME.text};">after</p>`);
  });

  it('escapes the title', () => {
    const escaped = wrapInEmailLayout({
      title: '"><script>x</script>',
      contentHtml: '',
      supportEmail: SUPPORT,
    });
    expect(escaped).toContain('<title>&quot;&gt;&lt;script&gt;x&lt;/script&gt;</title>');
    expect(escaped).not.toContain('<script');
  });

  it('shows the support address in the footer as a mailto link, escaped', () => {
    expect(html).toContain(
      `Email <a href="mailto:${SUPPORT}" style="color:${EMAIL_THEME.primary};text-decoration:underline;">${SUPPORT}</a>`,
    );
    const odd = wrapInEmailLayout({
      title: 'Subject',
      contentHtml: '',
      supportEmail: 'a"b<c>@x.test',
    });
    expect(odd).not.toContain('a"b<c>');
    expect(odd).toContain('a&quot;b&lt;c&gt;@x.test');
  });
});
