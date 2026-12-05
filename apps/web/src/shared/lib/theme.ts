import { createLocalStore } from './local-store';

export type ThemePreference = 'light' | 'dark' | 'system';

type ResolvedTheme = 'light' | 'dark';

const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

/** The inline script in `index.html` reads the same key before first paint. */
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

function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return preference;
}

function applyTheme(preference: ThemePreference): void {
  document.documentElement.classList.toggle('dark', resolveTheme(preference) === 'dark');
}

export const getThemePreference = themeStore.get;

export const subscribeThemePreference = themeStore.subscribe;

export function setThemePreference(preference: ThemePreference): void {
  themeStore.set(preference);
  applyTheme(preference);
}

/**
 * The inline script in `index.html` already set the class before first paint, so call this once at
 * startup.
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
