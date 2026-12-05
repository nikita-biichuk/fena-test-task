import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Theme = 'light' | 'dark';
type Tokens = Record<string, string>;

const STYLESHEET = join(import.meta.dirname, '../src/app/styles/index.css');

/** WCAG 2.2 AA: text needs 4.5:1, a control border, the focus ring and a filled control need 3:1. */
const MINIMUM = { text: 4.5, control: 3 } as const;
type Kind = keyof typeof MINIMUM;

interface Pair {
  kind: Kind;
  front: string;
  back: string;
}

const text = (front: string, ...backs: string[]): Pair[] =>
  backs.map((back) => ({ kind: 'text', front, back }));
const control = (front: string, ...backs: string[]): Pair[] =>
  backs.map((back) => ({ kind: 'control', front, back }));

/** The token pairs each kind of toast takes; `shared/ui/sonner.tsx` maps them and a test keeps both in step. */
export const TOAST_TOKENS = {
  success: { bg: 'success', text: 'success-foreground' },
  error: { bg: 'destructive', text: 'destructive-foreground' },
  warning: { bg: 'warning', text: 'warning-foreground' },
  info: { bg: 'primary', text: 'primary-foreground' },
  normal: { bg: 'popover', text: 'popover-foreground' },
} as const;

/** Every pair a component puts next to each other, by token name. */
export const PAIRS: readonly Pair[] = [
  ...text('foreground', 'background', 'card', 'popover', 'muted', 'secondary', 'accent'),
  ...text('card-foreground', 'card'),
  ...text('popover-foreground', 'popover'),
  ...text(
    'muted-foreground',
    'background',
    'card',
    'popover',
    'muted',
    'secondary',
    'accent',
    'sidebar',
  ),
  ...text('primary', 'background', 'card', 'popover'),
  ...text('primary-foreground', 'primary'),
  ...text('primary-foreground', 'primary-hover'),
  ...text('secondary-foreground', 'secondary'),
  ...text('accent-foreground', 'accent'),
  ...text('destructive', 'background', 'card', 'popover', 'muted'),
  ...text('destructive-foreground', 'destructive'),
  ...text('success', 'background', 'card', 'popover', 'muted'),
  ...text('success-foreground', 'success'),
  ...text('warning', 'background', 'card', 'popover', 'muted'),
  ...text('warning-foreground', 'warning'),
  ...text('sidebar-foreground', 'sidebar'),
  ...Object.values(TOAST_TOKENS).flatMap(({ bg, text: front }) => text(front, bg)),
  ...text('gradient-foreground', 'gradient-from', 'gradient-to'),
  ...text('gradient-from', 'gradient-foreground'),
  ...control('input', 'background', 'card', 'popover', 'sidebar'),
  ...control('ring', 'background', 'card', 'popover', 'sidebar', 'secondary', 'muted'),
  ...control('primary', 'background', 'card', 'sidebar', 'muted'),
];

function blockOf(css: string, selector: RegExp): string {
  const match = selector.exec(css);
  if (!match) throw new Error(`No ${selector} block in the stylesheet`);
  const start = css.indexOf('{', match.index) + 1;
  let depth = 1;
  let end = start;
  while (depth > 0 && end < css.length) {
    const char = css[end++];
    if (char === '{') depth++;
    if (char === '}') depth--;
  }
  return css.slice(start, end - 1);
}

function readTokens(block: string): Tokens {
  const tokens: Tokens = {};
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    if (name && value) tokens[name] = value.trim();
  }
  return tokens;
}

/** The light tokens are `:root`; the dark ones override them under `.dark`. */
export function readThemes(css = readFileSync(STYLESHEET, 'utf8')): Record<Theme, Tokens> {
  const light = readTokens(blockOf(css, /^:root\s*\{/m));
  const dark = { ...light, ...readTokens(blockOf(css, /^\.dark\s*\{/m)) };
  return { light, dark };
}

function channels(hex: string): number[] {
  return [0, 1, 2].map((index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16));
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = channels(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two 6 digit hex colors. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

export interface Result {
  theme: Theme;
  kind: Kind;
  front: string;
  back: string;
  ratio: number;
  minimum: number;
  ok: boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;

function colorOf(tokens: Tokens, name: string, theme: Theme): string {
  const value = tokens[name];
  if (!value || !HEX.test(value)) {
    throw new Error(
      `--${name} (${theme}) must be a 6 digit hex color, found "${value ?? 'nothing'}"`,
    );
  }
  return value;
}

/** `front` laid over `back` at `alpha`, as the browser composites a translucent layer. */
function blend(front: string, back: string, alpha: number): string {
  const back3 = channels(back);
  const mixed = channels(front).map((value, index) =>
    Math.round(value * alpha + (back3[index] ?? 0) * (1 - alpha)),
  );
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** Each point is how far along from `gradient-from` to `gradient-to` it sits. */
const GRADIENT_POINTS = [
  ['start', 0],
  ['middle', 0.5],
  ['end', 1],
] as const;

/** White text under the hover and open veil of an `inverse` button, along the gradient. */
function veilResults(tokens: Tokens, theme: Theme): Result[] {
  const weight = /^(\d+(?:\.\d+)?)%$/.exec(tokens['gradient-shade-weight'] ?? '');
  if (!weight) throw new Error(`--gradient-shade-weight (${theme}) must be a percentage`);
  const alpha = Number(weight[1]) / 100;
  const shade = colorOf(tokens, 'gradient-shade', theme);
  const front = colorOf(tokens, 'gradient-foreground', theme);
  const from = colorOf(tokens, 'gradient-from', theme);
  const to = colorOf(tokens, 'gradient-to', theme);
  return GRADIENT_POINTS.map(([point, share]) => {
    const under = blend(to, from, share);
    const ratio = contrastRatio(front, blend(shade, under, alpha));
    return {
      theme,
      kind: 'text',
      front: 'gradient-foreground',
      back: `gradient ${point} under the veil`,
      ratio,
      minimum: MINIMUM.text,
      ok: ratio >= MINIMUM.text,
    };
  });
}

/** Checks every pair in both themes, and the translucent states that no single token pair shows. */
export function checkContrast(themes = readThemes()): Result[] {
  const results: Result[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const tokens = themes[theme];
    for (const { kind, front, back } of PAIRS) {
      const ratio = contrastRatio(colorOf(tokens, front, theme), colorOf(tokens, back, theme));
      const minimum = MINIMUM[kind];
      results.push({ theme, kind, front, back, ratio, minimum, ok: ratio >= minimum });
    }
    results.push(...veilResults(tokens, theme));
  }
  return results;
}

if (process.argv[1] === import.meta.filename) {
  const results = checkContrast();
  for (const { theme, kind, front, back, ratio, minimum, ok } of results) {
    const line = `${ok ? 'ok  ' : 'FAIL'} ${theme.padEnd(5)} ${kind.padEnd(7)} ${front} on ${back}`;
    console.log(`${line.padEnd(64)} ${ratio.toFixed(2)} (min ${minimum})`);
  }
  if (results.some((result) => !result.ok)) process.exitCode = 1;
}
