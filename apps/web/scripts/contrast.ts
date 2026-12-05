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
  /** Set when the pair only exists in one theme. */
  only?: Theme;
}

const text = (front: string, ...backs: string[]): Pair[] =>
  backs.map((back) => ({ kind: 'text', front, back }));
const control = (front: string, ...backs: string[]): Pair[] =>
  backs.map((back) => ({ kind: 'control', front, back }));
/** Text that only the light theme sets: in dark the navy is too dark for text, so links and numerals take `foreground`. */
const lightText = (front: string, ...backs: string[]): Pair[] =>
  text(front, ...backs).map((pair) => ({ ...pair, only: 'light' }));
/** A mark that shows a state through its color alone, in one theme: the token that theme really draws it with. */
const indicator = (only: Theme, front: string, ...backs: string[]): Pair[] =>
  control(front, ...backs).map((pair) => ({ ...pair, only }));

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
  ...lightText('primary', 'background', 'card', 'popover', 'muted', 'secondary'),
  ...text('primary-foreground', 'primary', 'primary-hover'),
  ...text('sidebar-primary-foreground', 'sidebar-primary'),
  ...text('sidebar-accent-foreground', 'sidebar-accent'),
  ...text('secondary-foreground', 'secondary'),
  ...text('accent-foreground', 'accent'),
  ...text('destructive', 'background', 'card', 'popover', 'muted'),
  ...text('destructive-foreground', 'destructive'),
  ...text('success', 'background', 'card', 'popover', 'muted'),
  ...text('success-foreground', 'success'),
  ...text('warning', 'background', 'card', 'popover', 'muted'),
  ...text('warning-foreground', 'warning'),
  ...text('sidebar-foreground', 'sidebar', 'sidebar-accent'),
  ...text('muted-foreground', 'sidebar-accent'),
  ...Object.values(TOAST_TOKENS).flatMap(({ bg, text: front }) => text(front, bg)),
  ...text('gradient-foreground', 'gradient-from', 'gradient-to'),
  ...control('input', 'background', 'card', 'popover'),
  ...control('ring', 'background', 'card', 'popover', 'sidebar', 'secondary', 'muted'),
  // A button's navy fill is not checked against the surface on purpose: a text labelled button is
  // identified by its label, which WCAG 1.4.11 does not ask the fill to contrast with the page; the
  // label on the fill is a text pair above. Only navy that carries a state alone (a checked box
  // edge, the active tab and nav marks, the unsaved dot, the selected filter) is held to 3:1, and in
  // dark those take `foreground` since the navy is as dark as the page.
  ...indicator('light', 'primary', 'background', 'card', 'popover', 'muted', 'secondary'),
  ...indicator('dark', 'foreground', 'background', 'card', 'popover', 'muted', 'secondary'),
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

function toHex(values: number[]): string {
  return `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
}

/** A color token's value: an opaque 6 digit hex plus how opaque it is (below 1 for `/ 10%`). */
export interface Parsed {
  hex: string;
  alpha: number;
}

const HEX = /^#[0-9a-f]{6}$/i;
const OKLCH =
  /^oklch\(\s*(\d*\.?\d+)(%?)\s+(\d*\.?\d+)\s+(\d*\.?\d+)(?:\s*\/\s*(\d*\.?\d+)(%?))?\s*\)$/i;

/** `oklch` to sRGB (Ottosson's matrices), clipped to the gamut, as 8 bit channels. */
function oklchToChannels(lightness: number, chroma: number, hue: number): number[] {
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return rgb.map((value) => {
    const clipped = Math.min(1, Math.max(0, value));
    const encoded = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255);
  });
}

/** Reads a 6 digit hex or an `oklch(L C H)` / `oklch(L C H / A)` value; anything else is undefined. */
export function parseColor(value: string): Parsed | undefined {
  if (HEX.test(value)) return { hex: value.toLowerCase(), alpha: 1 };
  const match = OKLCH.exec(value.trim());
  if (!match) return undefined;
  const [, l, lPercent, c, h, a, aPercent] = match;
  const lightness = Number(l) / (lPercent ? 100 : 1);
  const alpha = a === undefined ? 1 : Number(a) / (aPercent ? 100 : 1);
  return { hex: toHex(oklchToChannels(lightness, Number(c), Number(h))), alpha };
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

function parsedOf(tokens: Tokens, name: string, theme: Theme): Parsed {
  const value = tokens[name];
  const parsed = value === undefined ? undefined : parseColor(value);
  if (!parsed) {
    throw new Error(
      `--${name} (${theme}) must be a 6 digit hex or an oklch color, found "${value ?? 'nothing'}"`,
    );
  }
  return parsed;
}

/** `front` laid over `back` at `alpha`, as the browser composites a translucent layer. */
function blend(front: string, back: string, alpha: number): string {
  const back3 = channels(back);
  return toHex(
    channels(front).map((value, index) => value * alpha + (back3[index] ?? 0) * (1 - alpha)),
  );
}

/** A translucent front token (a border of white at 10%) is composited over the surface it sits on. */
function colorOver(tokens: Tokens, name: string, theme: Theme, surface: string): string {
  const { hex, alpha } = parsedOf(tokens, name, theme);
  return alpha < 1 ? blend(hex, surface, alpha) : hex;
}

function surfaceOf(tokens: Tokens, name: string, theme: Theme): string {
  const { hex, alpha } = parsedOf(tokens, name, theme);
  if (alpha < 1) throw new Error(`--${name} (${theme}) is a surface and cannot be translucent`);
  return hex;
}

/** Checks every pair in both themes. */
export function checkContrast(themes = readThemes()): Result[] {
  const results: Result[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const tokens = themes[theme];
    for (const { kind, front, back, only } of PAIRS) {
      if (only && only !== theme) continue;
      const surface = surfaceOf(tokens, back, theme);
      const ratio = contrastRatio(colorOver(tokens, front, theme, surface), surface);
      const minimum = MINIMUM[kind];
      results.push({ theme, kind, front, back, ratio, minimum, ok: ratio >= minimum });
    }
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
