import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wrapInEmailLayout } from './email-layout';
import { EMAIL_BRAND_NAME, EMAIL_THEME } from './email-theme';

describe('wrapInEmailLayout', () => {
  const html = wrapInEmailLayout({ title: 'Subject', contentHtml: '<p>Body</p>' });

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
      contentHtml: '<p><a href="https://a.test" rel="noopener noreferrer">Go</a></p>',
    });
    expect(button).toMatch(
      /<td align="center" bgcolor="#14273f" style="[^"]*mso-padding-alt:12px 24px;[^"]*background-color:#14273f;?[^"]*"><a style="[^"]*padding:12px 24px/,
    );
  });

  it('gives a code block one background and a quoted paragraph the quote color', () => {
    const body = wrapInEmailLayout({
      title: 'Subject',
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
    const escaped = wrapInEmailLayout({ title: '"><script>x</script>', contentHtml: '' });
    expect(escaped).toContain('<title>&quot;&gt;&lt;script&gt;x&lt;/script&gt;</title>');
    expect(escaped).not.toContain('<script');
  });
});

/** `oklch(L C H)` to a 6 digit sRGB hex (Ottosson's matrices). A server test cannot import the web app, so this twins `oklchToChannels` in `apps/web/scripts/contrast.ts`: change both together. */
function oklchToHex(value: string): string {
  const [lightness = 0, chroma = 0, hue = 0] = (/^oklch\(([^)]*)\)$/.exec(value)?.[1] ?? '')
    .split(/\s+/)
    .map(Number);
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const channels = linear.map((channel) => {
    const clipped = Math.min(1, Math.max(0, channel));
    const encoded = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

describe('EMAIL_THEME', () => {
  const css = readFileSync(
    new URL('../../../../../../apps/web/src/app/styles/index.css', import.meta.url),
    'utf8',
  );
  const light = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'));
  const token = (name: string) => {
    const value = new RegExp(`--${name}:\\s*(oklch\\([^)]*\\)|#[0-9a-f]{6})`, 'i').exec(light)?.[1];
    return value?.startsWith('oklch') ? oklchToHex(value) : value;
  };

  it('mirrors the light tokens of the app stylesheet', () => {
    expect(EMAIL_THEME).toEqual({
      page: token('muted'),
      card: token('card'),
      text: token('foreground'),
      mutedText: token('muted-foreground'),
      border: token('border'),
      surface: token('muted'),
      primary: token('primary'),
      primaryHover: token('primary-hover'),
      primaryText: token('primary-foreground'),
    });
  });
});
