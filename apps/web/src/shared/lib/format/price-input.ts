export function minorToInput(minor: number | undefined): string {
  return minor === undefined ? '' : (minor / 100).toFixed(2);
}

/**
 * An empty text is `null` (not sold in that currency), a number with up to two decimals is that
 * price in minor units, anything else is `undefined`.
 */
export function inputToMinor(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
