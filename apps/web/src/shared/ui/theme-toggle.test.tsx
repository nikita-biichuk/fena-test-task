import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initTheme, THEME_STORAGE_KEY } from '@/shared/lib/theme';
import { ThemeToggle } from './theme-toggle';

/** A `matchMedia` that says whether the system is dark, and lets a test flip it. */
function stubSystemTheme(dark: boolean) {
  let matches = dark;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return matches;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return (next: boolean) => {
    matches = next;
    listeners.forEach((listener) => listener());
  };
}

async function choose(name: string) {
  const trigger = screen.getByRole('button', { name: /^Theme:/ });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitemradio', { name }));
}

const isDark = () => document.documentElement.classList.contains('dark');
const stored = () => localStorage.getItem(THEME_STORAGE_KEY);

describe('theme toggle', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark');
  });
  afterEach(() => {
    document.documentElement.classList.remove('dark');
  });

  it('defaults to the system theme, labelled for screen readers', () => {
    stubSystemTheme(false);
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Theme: System' })).toBeInTheDocument();
  });

  it('switches to dark, sets the class on <html> and remembers it', async () => {
    stubSystemTheme(false);
    render(<ThemeToggle />);
    await choose('Dark');
    expect(isDark()).toBe(true);
    expect(stored()).toBe('"dark"');
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
  });

  it('switches back to light and removes the class', async () => {
    stubSystemTheme(true);
    render(<ThemeToggle />);
    await choose('Dark');
    await choose('Light');
    expect(isDark()).toBe(false);
    expect(stored()).toBe('"light"');
  });

  it('starts from the stored choice and marks it in the menu', async () => {
    stubSystemTheme(false);
    localStorage.setItem(THEME_STORAGE_KEY, '"dark"');
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Theme:/ }), { key: 'Enter' });
    expect(await screen.findByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
  });

  it('follows the operating system while on system, and stops when a theme is picked', async () => {
    const setSystemDark = stubSystemTheme(false);
    const stop = initTheme();
    render(<ThemeToggle />);
    expect(isDark()).toBe(false);

    act(() => setSystemDark(true));
    expect(isDark()).toBe(true);

    await choose('Light');
    act(() => setSystemDark(true));
    expect(isDark()).toBe(false);
    stop();
  });

  it('still works when storage is blocked', async () => {
    stubSystemTheme(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    render(<ThemeToggle />);
    await choose('Dark');
    expect(isDark()).toBe(true);
    vi.restoreAllMocks();
  });
});
