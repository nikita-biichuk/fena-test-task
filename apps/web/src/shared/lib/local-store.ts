interface LocalStore<T> {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * `decode` turns what is stored (it may be old or edited by hand) into a valid value, or `null` to
 * fall back. If the browser blocks storage the value still works for this page view, it just does
 * not persist.
 */
export function createLocalStore<T>(
  key: string,
  decode: (raw: unknown) => T | null,
  fallback: T,
): LocalStore<T> {
  const listeners = new Set<() => void>();
  let lastRaw: string | null | undefined;
  let current = fallback;
  let memoryOnly = false;

  const notify = () => listeners.forEach((listener) => listener());

  function get(): T {
    if (memoryOnly) return current;
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return current;
    }
    if (raw !== lastRaw) {
      lastRaw = raw;
      try {
        current = raw === null ? fallback : (decode(JSON.parse(raw)) ?? fallback);
      } catch {
        current = fallback;
      }
    }
    return current;
  }

  function set(value: T): void {
    current = value;
    try {
      const raw = JSON.stringify(value);
      localStorage.setItem(key, raw);
      lastRaw = raw;
    } catch {
      memoryOnly = true;
    }
    notify();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }

  return { get, set, subscribe };
}
