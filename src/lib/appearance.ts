import type { ThemePreference } from '../types';

const THEME_KEY = 'yunmo.studio.theme';

function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** The UI theme is shared by both workspaces instead of belonging to one site. */
export function readStoredTheme(): ThemePreference | null {
  try {
    if (typeof window === 'undefined') return null;
    const value = window.localStorage.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredTheme(theme: ThemePreference): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Theme persistence is a preference; failing to save it must not break editing.
  }
}
