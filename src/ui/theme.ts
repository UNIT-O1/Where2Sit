// Light/dark theme: light by default, dark only if the user picks it; the pick is remembered.
// The theme is the data-theme attribute on <html>; styles.css does the rest.
import { THEME_CHROME_COLORS, THEME_STORAGE_KEY } from '../config';

export type Theme = 'light' | 'dark';

const listeners = new Set<(theme: Theme) => void>();

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null; // storage blocked (private mode): the choice just lasts for this visit
  }
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function setTheme(theme: Theme, persist: boolean): void {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_CHROME_COLORS[theme]);
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // not persisted; see storedTheme
    }
  }
  listeners.forEach((listener) => listener(theme));
}

/** Applies the saved theme, or light. The system's dark setting is deliberately ignored. */
export function initTheme(): void {
  setTheme(storedTheme() ?? 'light', false);
}

/** Called after every theme change, so things that read colours once (the map) can redraw. */
export function subscribeTheme(listener: (theme: Theme) => void): void {
  listeners.add(listener);
}

/** A button that names the theme it switches to. */
export function createThemeToggle(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-toggle';
  const sync = (theme: Theme) => {
    const next = theme === 'dark' ? 'light' : 'dark';
    button.textContent = next === 'dark' ? 'Dark' : 'Light';
    button.setAttribute('aria-label', `Switch to ${next} theme`);
  };
  sync(currentTheme());
  subscribeTheme(sync);
  button.addEventListener('click', () => {
    setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
  });
  return button;
}
