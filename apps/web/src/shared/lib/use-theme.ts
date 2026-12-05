import { useSyncExternalStore } from 'react';
import {
  getThemePreference,
  setThemePreference,
  subscribeThemePreference,
  type ThemePreference,
} from './theme';

/** The theme preference (light, dark or system) and a setter that stores and applies it. */
export function useTheme(): {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} {
  const preference = useSyncExternalStore(
    subscribeThemePreference,
    getThemePreference,
    getThemePreference,
  );
  return { preference, setPreference: setThemePreference };
}
