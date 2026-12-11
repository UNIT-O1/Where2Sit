import { beforeEach, describe, expect, test, vi } from 'vitest';
import { buildLayout, setLoadingStatus } from '../src/ui/layout';
import { createSheet, type SheetHooks } from '../src/ui/sheet';

function setup(hasResult: boolean) {
  const app = document.createElement('div');
  const { parts, status } = buildLayout(app);
  const hooks = {
    hasResult: vi.fn(() => hasResult),
    summaryText: vi.fn(() => '← Sit Left · 3h 05m'),
    fitRoute: vi.fn<SheetHooks['fitRoute']>(),
  };
  return { parts, status, hooks, sheet: createSheet(parts, hooks) };
}

beforeEach(() => {
  window.innerWidth = 400;
  window.innerHeight = 800;
});

describe('sheet states', () => {
  test('input shows only the form and sizes itself', () => {
    const { parts, sheet } = setup(false);
    sheet.setState('input');
    expect(parts.sheet.dataset.state).toBe('input');
    expect(parts.sheet.style.height).toBe('auto');
    expect(parts.formContainer.hidden).toBe(false);
    expect(parts.result.hidden).toBe(true);
    expect(parts.compactSummary.hidden).toBe(true);
  });

  test('result shows only the result, clamped to the config heights, and refits the map', () => {
    const { parts, hooks, sheet } = setup(true);
    sheet.setState('result');
    expect(parts.formContainer.hidden).toBe(true);
    expect(parts.result.hidden).toBe(false);
    expect(parts.sheet.style.height).toBe('608px'); // 76% of 800
    expect(hooks.fitRoute).toHaveBeenCalledWith([0, 24], [0, 632]);
  });

  test('compact shows only the summary line', () => {
    const { parts, hooks, sheet } = setup(true);
    sheet.setState('compact');
    expect(parts.compactSummary.hidden).toBe(false);
    expect(parts.compactSummary.textContent).toBe('← Sit Left · 3h 05m');
    expect(parts.result.hidden).toBe(true);
    expect(parts.sheet.style.height).toBe('90px'); // 12% of 800 is 96, clamped to the 90 maximum
    expect(hooks.fitRoute).toHaveBeenCalledWith([0, 24], [0, 114]);
  });

  test('without a result the map is never refitted and no summary is requested', () => {
    const { hooks, sheet } = setup(false);
    sheet.setState('input');
    sheet.setState('result');
    expect(hooks.fitRoute).not.toHaveBeenCalled();
    expect(hooks.summaryText).not.toHaveBeenCalled();
  });

  test('publishes the sheet height as --sheet-h so the map legend can ride above it', () => {
    const { sheet } = setup(true);
    sheet.setState('result');
    expect(document.documentElement.style.getPropertyValue('--sheet-h')).toBe('608px');
    sheet.setState('compact');
    expect(document.documentElement.style.getPropertyValue('--sheet-h')).toBe('90px');
  });

  test('tapping the collapsed summary opens the result', () => {
    const { parts, sheet } = setup(true);
    sheet.setState('compact');
    parts.compactSummary.click();
    expect(sheet.state()).toBe('result');
  });

  test('updateSummary re-reads the text only while there is a result', () => {
    const { parts, hooks, sheet } = setup(true);
    sheet.updateSummary();
    expect(parts.compactSummary.textContent).toBe('← Sit Left · 3h 05m');
    hooks.hasResult.mockReturnValue(false);
    hooks.summaryText.mockReturnValue('stale');
    sheet.updateSummary();
    expect(parts.compactSummary.textContent).toBe('← Sit Left · 3h 05m');
  });
});

describe('resize', () => {
  test('turning the phone recomputes the pixel heights', () => {
    const { parts, sheet } = setup(true);
    sheet.setState('result');
    expect(parts.sheet.style.height).toBe('608px');

    window.innerWidth = 800;
    window.innerHeight = 400;
    window.dispatchEvent(new Event('resize'));
    expect(parts.sheet.style.height).toBe('440px'); // 76% of 400 is 304, raised to the 440 minimum
  });

  test('a height-only change (address bar sliding) does not refit the map', () => {
    const { hooks, sheet } = setup(true);
    sheet.setState('result');
    hooks.fitRoute.mockClear();

    window.innerHeight = 700;
    window.dispatchEvent(new Event('resize'));
    expect(hooks.fitRoute).not.toHaveBeenCalled();
  });
});

describe('layout', () => {
  test('the loading status shows text and clears again', () => {
    const { status } = setup(false);
    setLoadingStatus(status, '1/3 Geocoding places…');
    expect(status.hidden).toBe(false);
    expect(status.className).toBe('status status-loading');
    setLoadingStatus(status, null);
    expect(status.hidden).toBe(true);
    expect(status.textContent).toBe('');
  });
});
