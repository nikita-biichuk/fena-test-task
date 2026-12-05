import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkContrast, contrastRatio, readThemes, TOAST_TOKENS } from './contrast';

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

  it('refuses a token that is not a 6 digit hex color', () => {
    const { light } = readThemes(':root { --background: oklch(1 0 0); }\n.dark { --ring: #fff; }');
    expect(() => checkContrast({ light, dark: light })).toThrow(/must be a 6 digit hex color/);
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

  it('checks the veil of a hovered inverse button along the whole gradient', () => {
    const veil = checkContrast().filter((result) => result.back.endsWith('under the veil'));
    expect(veil.map((result) => result.back)).toEqual([
      'gradient start under the veil',
      'gradient middle under the veil',
      'gradient end under the veil',
      'gradient start under the veil',
      'gradient middle under the veil',
      'gradient end under the veil',
    ]);
  });

  it('fails a veil that lightens the gradient, as a white overlay did', () => {
    const { light } = readThemes();
    const whiteVeil = { ...light, 'gradient-shade': '#ffffff', 'gradient-shade-weight': '40%' };
    const failing = checkContrast({ light: whiteVeil, dark: whiteVeil })
      .filter((result) => !result.ok && result.back.endsWith('under the veil'))
      .map((result) => `${result.theme}: ${result.back}`);
    expect(failing).toContain('light: gradient end under the veil');
    expect(failing).toContain('dark: gradient end under the veil');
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

  it('checks both themes', () => {
    const themes = new Set(checkContrast().map((result) => result.theme));
    expect([...themes]).toEqual(['light', 'dark']);
  });
});
