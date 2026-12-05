import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkContrast, contrastRatio, parseColor, readThemes, TOAST_TOKENS } from './contrast';

describe('theme contrast', () => {
  it('computes the WCAG ratio', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });

  it('reads both themes from the stylesheet, the dark one over the light', () => {
    const { light, dark } = readThemes(
      ':root { --background: #ffffff; --ring: #111111; }\n.dark { --background: #000000; }',
    );
    expect(light.background).toBe('#ffffff');
    expect(dark.background).toBe('#000000');
    expect(dark.ring).toBe('#111111');
  });

  it('refuses a token that is neither a hex nor an oklch color', () => {
    const { light } = readThemes(':root { --background: red; }\n.dark { --ring: #fff; }');
    expect(() => checkContrast({ light, dark: light })).toThrow(
      /must be a 6 digit hex or an oklch/,
    );
  });

  it('reads oklch values, with or without alpha and as percentages', () => {
    expect(parseColor('oklch(1 0 0)')).toEqual({ hex: '#ffffff', alpha: 1 });
    expect(parseColor('oklch(0 0 0)')).toEqual({ hex: '#000000', alpha: 1 });
    expect(parseColor('oklch(100% 0 0 / 10%)')).toEqual({ hex: '#ffffff', alpha: 0.1 });
    expect(parseColor('oklch(0.145 0 0 / 0.5)')?.alpha).toBe(0.5);
    expect(parseColor('oklch(0.2697 0.0515 255.021)')?.hex).toBe('#14273f');
    expect(parseColor('rgb(0 0 0)')).toBeUndefined();
  });

  it('composites a translucent token over the surface it sits on', () => {
    const { dark } = readThemes();
    const inputOn = (value: string, back: string) =>
      checkContrast({ light: dark, dark: { ...dark, input: value } }).find(
        (result) => result.theme === 'dark' && result.front === 'input' && result.back === back,
      );
    expect(inputOn('oklch(1 0 0 / 5%)', 'card')?.ok).toBe(false);
    expect(inputOn('oklch(1 0 0 / 60%)', 'card')?.ok).toBe(true);
  });

  it('meets AA for every text pair, control border and focus ring in both themes', () => {
    const failures = checkContrast()
      .filter((result) => !result.ok)
      .map(
        ({ theme, front, back, ratio, minimum }) =>
          `${theme}: ${front} on ${back} is ${ratio.toFixed(2)}, needs ${minimum}`,
      );
    expect(failures).toEqual([]);
  });

  it('checks the colors every kind of toast takes, as the toaster maps them', () => {
    const source = readFileSync(join(import.meta.dirname, '../src/shared/ui/sonner.tsx'), 'utf8');
    const checked = checkContrast();
    for (const [kind, { bg, text }] of Object.entries(TOAST_TOKENS)) {
      expect(source).toContain(`'--${kind}-bg': 'var(--${bg})'`);
      expect(source).toContain(`'--${kind}-text': 'var(--${text})'`);
      for (const theme of ['light', 'dark']) {
        expect(
          checked.some((r) => r.theme === theme && r.front === text && r.back === bg && r.ok),
        ).toBe(true);
      }
    }
  });

  it('draws a solid ring token on a focused toast and its buttons, apart from the toast color', () => {
    const css = readFileSync(join(import.meta.dirname, '../src/app/styles/index.css'), 'utf8');
    const rule = /\[data-sonner-toast\]:focus-visible,[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('var(--ring)');
    expect(rule).toContain('var(--background)');
    expect(rule).not.toMatch(/#|rgba?\(/);
    expect(css).toContain('[data-close-button], [data-button]');
    // The ring sits on the page, so it is the ring on background, card and popover that must hold.
    const pairs = new Set(
      checkContrast()
        .filter((result) => result.front === 'ring' && result.ok)
        .map((result) => result.back),
    );
    for (const back of ['background', 'card', 'popover']) expect(pairs).toContain(back);
  });

  it('uses the same navy in both themes and checks the indicators with the token each theme draws', () => {
    const { light, dark } = readThemes();
    for (const token of ['primary', 'sidebar-primary', 'gradient-from']) {
      expect(parseColor(light[token] ?? '')?.hex).toBe('#14273f');
    }
    for (const token of ['primary', 'sidebar-primary']) {
      expect(parseColor(dark[token] ?? '')?.hex).toBe('#14273f');
    }
    const checked = checkContrast();
    const hasIndicator = (theme: string, front: string, back: string) =>
      checked.some((r) => r.theme === theme && r.front === front && r.back === back && r.ok);
    for (const back of ['background', 'card', 'popover', 'muted']) {
      expect(hasIndicator('light', 'primary', back)).toBe(true);
      expect(hasIndicator('dark', 'foreground', back)).toBe(true);
    }
    expect(checked.some((r) => r.theme === 'dark' && r.front === 'primary')).toBe(false);
  });

  it('checks both themes', () => {
    const themes = new Set(checkContrast().map((result) => result.theme));
    expect([...themes]).toEqual(['light', 'dark']);
  });
});
