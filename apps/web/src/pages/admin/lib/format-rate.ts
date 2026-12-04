/** A ratio from 0 to 1 as a percentage such as `75%` or `33.3%`. `null` (nothing to divide by) is a dash. */
export function formatRate(rate: number | null): string {
  if (rate === null) return '—';
  const percent = Math.round(rate * 1000) / 10;
  return `${percent}%`;
}
