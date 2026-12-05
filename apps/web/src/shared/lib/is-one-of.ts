export function isOneOf<T extends string>(list: readonly T[]) {
  return (value: string | null | undefined): value is T =>
    value !== null && value !== undefined && (list as readonly string[]).includes(value);
}
