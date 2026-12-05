import { describe, expect, it } from 'vitest';
import { EMAIL_TEMPLATE_DEFINITIONS } from '@fena-test-task/shared';
import { escapeMarkdownValue, renderEmail, renderEmailBody } from './render-email';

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
  it('puts the sanitised body inside the branded layout and keeps the text part as it was', () => {
    const body = renderEmailBody(template('Hello **{{name}}**'), { name: 'Ada' });
    const email = renderEmail(template('Hello **{{name}}**'), { name: 'Ada' });
    expect(email.subject).toBe('Hi Ada');
    expect(email.bodyText).toBe(body.bodyText);
    expect(email.bodyHtml).toContain('<title>Hi Ada</title>');
    expect(email.bodyHtml).toContain('Hello <strong style="');
  });

  it('keeps an admin written tag or script out of the layout', () => {
    const email = renderEmail(template('<script>alert(1)</script> {{name}}', 'Hi {{name}}'), {
      name: '<img src=x onerror=alert(1)>',
    });
    expect(email.bodyHtml).not.toMatch(/<(script|img)[\s>]/i);
    expect(email.bodyHtml).toContain('<title>Hi &lt;img src=x onerror=alert(1)&gt;</title>');
  });

  it('shows a link that stands alone as a button and leaves a link in a sentence as a link', () => {
    const email = renderEmail(
      template('[Log in]({{link}})\n\nOr read [the terms](https://example.com/terms) first.'),
      { link: 'https://app.test/login?token=a&b=c' },
    );
    expect(email.bodyHtml).toMatch(
      /<td bgcolor="#14273f"[^>]*><a style="[^"]*background:#14273f[^"]*" href="https:\/\/app\.test\/login\?token=a&amp;b=c"[^>]*>Log in<\/a>/,
    );
    expect(email.bodyHtml).toMatch(
      /<a style="color:#14273f;text-decoration:underline;" href="https:\/\/example\.com\/terms"/,
    );
  });
});

describe('escapeMarkdownValue', () => {
  it('escapes every ASCII punctuation character and strips control characters', () => {
    expect(escapeMarkdownValue('a*b_c')).toBe('a\\*b\\_c');
    expect(escapeMarkdownValue('a\u0000b')).toBe('ab');
  });
});
