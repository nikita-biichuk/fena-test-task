/** The private order token from a URL fragment such as `#token=abc`, or `undefined`. */
export function orderTokenFromHash(hash: string): string | undefined {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
  return token && token.length > 0 ? token : undefined;
}
