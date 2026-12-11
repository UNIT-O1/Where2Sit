import { beforeEach, describe, expect, test, vi } from 'vitest';
import { THEME_STORAGE_KEY } from '../src/config';

// theme.ts keeps module state (its listeners), so each test gets a fresh copy.
async function load() {
  vi.resetModules();
  return import('../src/ui/theme');
}

function mockSystem(dark: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: dark,
    addEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" content="#f3f0e8">';
});

describe('theme', () => {
  test('is light when nothing is saved, even if the system prefers dark', async () => {
    mockSystem(true);
    const theme = await load();
    theme.initTheme();
    expect(theme.currentTheme()).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe(
      '#f3f0e8',
    );
  });

  test('a saved dark choice is kept', async () => {
    mockSystem(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const theme = await load();
    theme.initTheme();
    expect(theme.currentTheme()).toBe('dark');
  });

  test('the toggle names the theme it switches to, flips, saves and notifies', async () => {
    mockSystem(false);
    const theme = await load();
    theme.initTheme();
    const seen: string[] = [];
    theme.subscribeTheme((t) => seen.push(t));

    const button = theme.createThemeToggle();
    expect(button.textContent).toBe('Dark');
    expect(button.getAttribute('aria-label')).toBe('Switch to dark theme');

    button.click();
    expect(theme.currentTheme()).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(button.textContent).toBe('Light');
    expect(button.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(seen).toEqual(['dark']);

    button.click();
    expect(theme.currentTheme()).toBe('light');
  });

  test('works when storage is blocked', async () => {
    mockSystem(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const theme = await load();
    theme.initTheme();
    theme.createThemeToggle().click();
    expect(theme.currentTheme()).toBe('dark');
    vi.restoreAllMocks();
  });
});
