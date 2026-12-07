/** `1 order`, `2 orders`: the count with its noun in the right number, for accessible names. */
export function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
