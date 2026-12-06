import { describe, expect, it } from 'vitest';
import { EMAIL_TEMPLATE_DEFINITIONS } from '@fena-test-task/shared';
import { escapeMarkdownValue, renderEmail, renderEmailBody } from './render-email';

const SUPPORT = 'support@shop.test';
const template = (bodyMarkdown: string, subject = 'Hi {{name}}') => ({ subject, bodyMarkdown });

describe('renderEmailBody', () => {
  it('substitutes variables in the subject and the body', () => {
    const email = renderEmailBody(template('Hello **{{name}}**'), { name: 'Ada' });
    expect(email.subject).toBe('Hi Ada');
    expect(email.contentHtml).toBe('<p>Hello <strong>Ada</strong></p>\n');
    expect(email.bodyText).toBe('Hello Ada');
  });

  it('escapes HTML in values', () => {
    const email = renderEmailBody(template('Hello {{name}}'), {
      name: '<script>alert(1)</script><img src=x onerror=alert(1)>',
    });
    expect(email.contentHtml).not.toContain('<script');
    expect(email.contentHtml).not.toContain('<img');
    expect(email.contentHtml).toContain('&lt;script&gt;');
  });

  it('keeps Markdown in a value inert', () => {
    const email = renderEmailBody(template('Note: {{name}}'), {
      name: '# Heading\n- item\n**bold** [click](https://evil.test) `code` _it_',
    });
    expect(email.contentHtml).not.toMatch(/<h1|<ul|<li|<strong|<em|<code|<a /);
    expect(email.contentHtml).toContain('**bold**');
    expect(email.contentHtml).toContain('[click](https://evil.test)');
  });

  it('reads the address of a link whose title ends in href=', () => {
    const email = renderEmailBody(template('[Open](https://a.test "see href=")'), {});
    expect(email.bodyText).toBe('Open (https://a.test)');
  });

  it('keeps line breaks of a value', () => {
    const email = renderEmailBody(template('{{name}}'), { name: 'one\ntwo' });
    expect(email.contentHtml).toContain('one<br />\ntwo');
    expect(email.bodyText).toBe('one\ntwo');
  });

  it('turns a value into a link only through the template, and only for safe schemes', () => {
    const safe = renderEmailBody(template('[Open]({{link}})'), {
      link: 'https://app.test/login?token=a&b=c',
    });
    expect(safe.contentHtml).toContain(
      '<a href="https://app.test/login?token=a&amp;b=c" rel="noopener noreferrer">Open</a>',
    );
    expect(safe.bodyText).toBe('Open (https://app.test/login?token=a&b=c)');

    const unsafe = renderEmailBody(template('[Open]({{link}})'), { link: 'javascript:alert(1)' });
    expect(unsafe.contentHtml).not.toContain('href');
  });

  it('never expands a variable that appears inside a value', () => {
    const email = renderEmailBody(template('{{name}} {{other}}'), {
      name: '{{other}}',
      other: 'SECRET',
    });
    expect(email.contentHtml).toContain('{{other}}'); // shown as literal text
    expect(email.contentHtml.match(/SECRET/g)).toHaveLength(1);
  });

  it('turns raw HTML in the template itself into text', () => {
    const email = renderEmailBody(template('<script>alert(1)</script> <b>hi</b> {{name}}'), {
      name: 'x',
    });
    expect(email.contentHtml).not.toContain('<script');
    expect(email.contentHtml).not.toContain('<b>');
  });

  it('flattens line breaks in the subject so a value cannot add a header', () => {
    const email = renderEmailBody(template('x'), { name: 'Ada\r\nBcc: evil@example.com' });
    expect(email.subject).toBe('Hi Ada Bcc: evil@example.com');
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it('renders an optional variable that was not given as empty text', () => {
    expect(renderEmailBody(template('Total {{total}}.'), {}).bodyText).toBe('Total .');
  });

  it('renders every default template with its sample values without leaving a variable behind', () => {
    for (const definition of Object.values(EMAIL_TEMPLATE_DEFINITIONS)) {
      const variables = Object.fromEntries(
        definition.variables.map((v) => [v.name, `value-${v.name}`]),
      );
      const email = renderEmailBody(
        { subject: definition.defaultSubject, bodyMarkdown: definition.defaultBodyMarkdown },
        variables,
      );
      expect(email.subject).not.toContain('{{');
      expect(email.contentHtml).not.toContain('{{');
    }
  });
});

describe('renderEmail', () => {
  it('puts the sanitised body inside the branded layout and the body text above the footer line', () => {
    const body = renderEmailBody(template('Hello **{{name}}**'), { name: 'Ada' });
    const email = renderEmail(template('Hello **{{name}}**'), { name: 'Ada' }, SUPPORT);
    expect(email.subject).toBe('Hi Ada');
    expect(email.bodyText).toBe(
      `${body.bodyText}\n\n--\nNeed help? Email ${SUPPORT} or reply to this email.`,
    );
    expect(email.bodyHtml).toContain('<title>Hi Ada</title>');
    expect(email.bodyHtml).toContain('Hello <strong style="');
  });

  it('keeps an admin written tag or script out of the layout', () => {
    const email = renderEmail(
      template('<script>alert(1)</script> {{name}}', 'Hi {{name}}'),
      { name: '<img src=x onerror=alert(1)>' },
      SUPPORT,
    );
    expect(email.bodyHtml).not.toMatch(/<(script|img)[\s>]/i);
    expect(email.bodyHtml).toContain('<title>Hi &lt;img src=x onerror=alert(1)&gt;</title>');
  });

  it('shows a link that stands alone as a button and leaves a link in a sentence as a link', () => {
    const email = renderEmail(
      template('[Log in]({{link}})\n\nOr read [the terms](https://example.com/terms) first.'),
      { link: 'https://app.test/login?token=a&b=c' },
      SUPPORT,
    );
    expect(email.bodyHtml).toMatch(
      /<td align="center" bgcolor="#14273f" style="[^"]*background-color:#14273f[^"]*"><a style="[^"]*padding:12px 24px[^"]*" href="https:\/\/app\.test\/login\?token=a&amp;b=c"[^>]*>Log in<\/a>/,
    );
    expect(email.bodyHtml).toMatch(
      /<a style="color:#14273f;text-decoration:underline;" href="https:\/\/example\.com\/terms"/,
    );
  });
});

describe('renderEmail support address', () => {
  it('fills the supportEmail variable and the footer from the setting, ahead of a stored value', () => {
    const email = renderEmail(
      template('Write to {{supportEmail}}.'),
      { supportEmail: 'stale@old.test' },
      SUPPORT,
    );
    expect(email.bodyText).toContain('Write to support@shop.test.');
    expect(email.bodyHtml).toContain('mailto:support@shop.test');
    expect(email.bodyHtml).not.toContain('stale@old.test');
  });
});

describe('renderEmail with markup characters in a link', () => {
  const OPENING_TAG =
    /^<a style="[^"<>]*" href="[^"<>]*"( title="[^"<>]*")? rel="noopener noreferrer">$/;
  const html = (bodyMarkdown: string) => renderEmail(template(bodyMarkdown), {}, SUPPORT).bodyHtml;
  // The footer's own support link is not part of what the template wrote.
  const openingTags = (document: string) =>
    (document.match(/<a[\s>][^>]*>/g) ?? []).filter((tag) => !tag.includes(`mailto:${SUPPORT}`));
  const buttons = (document: string) => document.match(/mso-padding-alt/g)?.length ?? 0;

  it('cannot leave the title attribute through a quote and a tag', () => {
    const document = html('[Open](https://a.test "t\\"><b onclick=1>\' ")');
    expect(openingTags(document)).toHaveLength(1);
    expect(openingTags(document)[0]).toMatch(OPENING_TAG);
    expect(document).not.toMatch(/<b[\s>]/);
    expect(document.replace(/="[^"]*"/g, '=""')).not.toContain('onclick');
    expect(buttons(document)).toBe(1);
  });

  it('keeps a tag typed as the link text from opening a second link or a second button', () => {
    const document = html('[<a href=x onclick=1>](https://a.test)');
    expect(openingTags(document)).toHaveLength(1);
    expect(openingTags(document)[0]).toMatch(OPENING_TAG);
    expect(document).toContain('&lt;a href=x onclick=1&gt;</a>');
    expect(buttons(document)).toBe(1);
  });

  it('keeps quotes and angle brackets of an address and a sentence link inside their attributes', () => {
    const document = html(
      'Read [it\'s "here"](https://a.test/?q=\'1\'&r="2"&s=<3>) now.\n\n[Go](https://b.test/"><i>)',
    );
    const tags = openingTags(document);
    expect(tags).toHaveLength(2);
    for (const tag of tags) expect(tag).toMatch(OPENING_TAG);
    expect(document).not.toMatch(/<i[\s>]/);
    expect(buttons(document)).toBe(1);
  });
});

describe('escapeMarkdownValue', () => {
  it('escapes every ASCII punctuation character and strips control characters', () => {
    expect(escapeMarkdownValue('a*b_c')).toBe('a\\*b\\_c');
    expect(escapeMarkdownValue('a\u0000b')).toBe('ab');
  });
});
