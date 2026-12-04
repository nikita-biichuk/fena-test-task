import { Writable } from 'node:stream';

/** A log stream for `LOG_DESTINATION` that collects every JSON log line it receives, so tests can assert on them. */
export function captureLogLines(): { destination: Writable; lines: Record<string, unknown>[] } {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      for (const line of String(chunk).split('\n').filter(Boolean)) {
        try {
          lines.push(JSON.parse(line) as Record<string, unknown>);
        } catch {
          // not a JSON line
        }
      }
      callback();
    },
  });
  return { destination, lines };
}
