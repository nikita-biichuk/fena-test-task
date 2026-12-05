import { createLocalStore } from './local-store';

/** What the person picked: a fixed theme, or follow the operating system. */
export type ThemePreference = 'light' | 'dark' | 'system';

/** The theme that is actually showing. */
export type ResolvedTheme = 'light' | 'dark';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

/** The `localStorage` key. The inline script in `index.html` reads the same key before first paint. */
export const THEME_STORAGE_KEY = 'fena-test-task.theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

const themeStore = createLocalStore<ThemePreference>(
  THEME_STORAGE_KEY,
  (raw) => THEME_PREFERENCES.find((preference) => preference === raw) ?? null,
  'system',
);

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

/** The theme a preference shows right now. */
export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return preference;
}

function applyTheme(preference: ThemePreference): void {
  document.documentElement.classList.toggle('dark', resolveTheme(preference) === 'dark');
}

/** The stored preference (`system` when nothing valid is stored). */
export const getThemePreference = themeStore.get;

/** Subscribes to changes of the preference, including from other tabs. */
export const subscribeThemePreference = themeStore.subscribe;

/** Stores the preference and applies it to the page at once. */
export function setThemePreference(preference: ThemePreference): void {
  themeStore.set(preference);
  applyTheme(preference);
}

/**
 * Applies the stored preference and keeps the page in step with it: when the operating system
 * changes while on `system`, and when another tab changes the choice. Call once at startup (the
 * inline script in `index.html` already set the class before first paint).
 */
export function initTheme(): () => void {
  applyTheme(themeStore.get());
  const unsubscribe = themeStore.subscribe(() => applyTheme(themeStore.get()));
  if (typeof window.matchMedia !== 'function') return unsubscribe;
  const query = window.matchMedia(DARK_QUERY);
  const onSystemChange = () => {
    if (themeStore.get() === 'system') applyTheme('system');
  };
  query.addEventListener('change', onSystemChange);
  return () => {
    unsubscribe();
    query.removeEventListener('change', onSystemChange);
  };
}
