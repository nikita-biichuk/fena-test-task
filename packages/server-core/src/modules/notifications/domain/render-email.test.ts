import { describe, expect, it } from 'vitest';
import { EMAIL_TEMPLATE_DEFINITIONS } from '@fena-test-task/shared';
import { escapeMarkdownValue, renderEmail } from './render-email';

const template = (bodyMarkdown: string, subject = 'Hi {{name}}') => ({ subject, bodyMarkdown });

describe('renderEmail', () => {
  it('substitutes variables in the subject and the body', () => {
    const email = renderEmail(template('Hello **{{name}}**'), { name: 'Ada' });
    expect(email.subject).toBe('Hi Ada');
    expect(email.bodyHtml).toBe('<p>Hello <strong>Ada</strong></p>\n');
    expect(email.bodyText).toBe('Hello Ada');
  });

  it('escapes HTML in values', () => {
    const email = renderEmail(template('Hello {{name}}'), {
      name: '<script>alert(1)</script><img src=x onerror=alert(1)>',
    });
    expect(email.bodyHtml).not.toContain('<script');
    expect(email.bodyHtml).not.toContain('<img');
    expect(email.bodyHtml).toContain('&lt;script&gt;');
  });

  it('keeps Markdown in a value inert', () => {
    const email = renderEmail(template('Note: {{name}}'), {
      name: '# Heading\n- item\n**bold** [click](https://evil.test) `code` _it_',
    });
    expect(email.bodyHtml).not.toMatch(/<h1|<ul|<li|<strong|<em|<code|<a /);
    expect(email.bodyHtml).toContain('**bold**');
    expect(email.bodyHtml).toContain('[click](https://evil.test)');
  });

  it('keeps line breaks of a value', () => {
    const email = renderEmail(template('{{name}}'), { name: 'one\ntwo' });
    expect(email.bodyHtml).toContain('one<br />\ntwo');
    expect(email.bodyText).toBe('one\ntwo');
  });

  it('turns a value into a link only through the template, and only for safe schemes', () => {
    const safe = renderEmail(template('[Open]({{link}})'), {
      link: 'https://app.test/login?token=a&b=c',
    });
    expect(safe.bodyHtml).toContain(
      '<a href="https://app.test/login?token=a&amp;b=c" rel="noopener noreferrer">Open</a>',
    );
    expect(safe.bodyText).toBe('Open (https://app.test/login?token=a&b=c)');

    const unsafe = renderEmail(template('[Open]({{link}})'), { link: 'javascript:alert(1)' });
    expect(unsafe.bodyHtml).not.toContain('href');
  });

  it('never expands a variable that appears inside a value', () => {
    const email = renderEmail(template('{{name}} {{other}}'), {
      name: '{{other}}',
      other: 'SECRET',
    });
    expect(email.bodyHtml).toContain('{{other}}'); // shown as literal text
    expect(email.bodyHtml.match(/SECRET/g)).toHaveLength(1);
  });

  it('turns raw HTML in the template itself into text', () => {
    const email = renderEmail(template('<script>alert(1)</script> <b>hi</b> {{name}}'), {
      name: 'x',
    });
    expect(email.bodyHtml).not.toContain('<script');
    expect(email.bodyHtml).not.toContain('<b>');
  });

  it('flattens line breaks in the subject so a value cannot add a header', () => {
    const email = renderEmail(template('x'), { name: 'Ada\r\nBcc: evil@example.com' });
    expect(email.subject).toBe('Hi Ada Bcc: evil@example.com');
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it('renders an optional variable that was not given as empty text', () => {
    expect(renderEmail(template('Total {{total}}.'), {}).bodyText).toBe('Total .');
  });

  it('renders every default template with its sample values without leaving a variable behind', () => {
    for (const definition of Object.values(EMAIL_TEMPLATE_DEFINITIONS)) {
      const variables = Object.fromEntries(
        definition.variables.map((v) => [v.name, `value-${v.name}`]),
      );
      const email = renderEmail(
        { subject: definition.defaultSubject, bodyMarkdown: definition.defaultBodyMarkdown },
        variables,
      );
      expect(email.subject).not.toContain('{{');
      expect(email.bodyHtml).not.toContain('{{');
    }
  });
});

describe('escapeMarkdownValue', () => {
  it('escapes every ASCII punctuation character and strips control characters', () => {
    expect(escapeMarkdownValue('a*b_c')).toBe('a\\*b\\_c');
    expect(escapeMarkdownValue('a\u0000b')).toBe('ab');
  });
});
