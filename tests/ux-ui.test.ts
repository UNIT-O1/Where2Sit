import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SHARE_FEEDBACK_MS } from '../src/config';
import type { BlockSun } from '../src/core/sunvector';
import type { Block } from '../src/core/types';
import { formatStep } from '../src/ui/format';
import { initForm } from '../src/ui/form';
import { renderMetrics } from '../src/ui/metrics';
import {
  decodeTripFromHash,
  encodeTripToHash,
  renderShareActions,
  type ShareState,
} from '../src/ui/share';
import { describeSun, renderSunReadout } from '../src/ui/sunvector';
import { createBlockSelection } from '../src/ui/sync';
import { renderTimeline } from '../src/ui/timeline';

/** The date and time dropdowns, read and written as one local datetime string. */
function whenControls(container: HTMLElement) {
  const date = container.querySelector<HTMLInputElement>('#sunside-when')!;
  const [hour, minute, period] = [
    ...container.querySelectorAll<HTMLSelectElement>('.when-picker select'),
  ] as [HTMLSelectElement, HTMLSelectElement, HTMLSelectElement];
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    get value() {
      if (!date.value) return '';
      const h = (Number(hour.value) % 12) + (period.value === 'PM' ? 12 : 0);
      return `${date.value}T${pad(h)}:${minute.value}`;
    },
    set value(v: string) {
      const [d = '', t = ''] = v.split('T');
      const [h = 0, m = 0] = t.split(':').map(Number);
      date.value = d;
      period.value = h >= 12 ? 'PM' : 'AM';
      hour.value = String(h % 12 || 12);
      minute.value = pad(m);
    },
    get disabled() {
      return date.disabled && hour.disabled && minute.disabled && period.disabled;
    },
  };
}

const trip: ShareState = {
  from: { lat: 41.65606, lon: -0.87734 },
  to: { lat: 40.41678, lon: -3.70379 },
  departureLocal: '2026-09-28T14:30',
  mode: 'seek',
};

describe('share hash (whitepaper 5.7)', () => {
  test('encodes in the documented format', () => {
    expect(encodeTripToHash(trip)).toBe(
      '#f=41.65606,-0.87734&t=40.41678,-3.70379&d=2026-09-28T14:30&m=seek',
    );
  });

  test('round-trips', () => {
    expect(decodeTripFromHash(encodeTripToHash(trip))).toEqual(trip);
  });

  test('a missing or unknown mode means avoid', () => {
    expect(decodeTripFromHash('#f=1,2&t=3,4&d=2026-01-01T09:00')!.mode).toBe('avoid');
    expect(decodeTripFromHash('#f=1,2&t=3,4&d=2026-01-01T09:00&m=x')!.mode).toBe('avoid');
  });

  test.each([
    '',
    '#',
    '#f=1,2&t=3,4',
    '#f=1,2&d=2026-01-01T09:00',
    '#f=91,2&t=3,4&d=2026-01-01T09:00',
    '#f=1,181&t=3,4&d=2026-01-01T09:00',
    '#f=a,b&t=3,4&d=2026-01-01T09:00',
    '#f=1&t=3,4&d=2026-01-01T09:00',
    '#f=1,2&t=3,4&d=tomorrow',
  ])('rejects %j', (hash) => {
    expect(decodeTripFromHash(hash)).toBeNull();
  });
});

describe('renderShareActions', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('copies the link, confirms in text, then clears the message', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const el = document.createElement('div');
    renderShareActions(el, () => 'https://example.test/#x');

    el.querySelector<HTMLButtonElement>('button')!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(writeText).toHaveBeenCalledWith('https://example.test/#x');
    expect(el.querySelector('.feedback')!.textContent).toBe('Link copied to clipboard');
    expect(el.querySelector('.feedback')!.getAttribute('aria-live')).toBe('polite');

    await vi.advanceTimersByTimeAsync(SHARE_FEEDBACK_MS);
    expect(el.querySelector('.feedback')!.textContent).toBe('');
  });

  test('says so when the clipboard is unavailable', async () => {
    vi.stubGlobal('navigator', {});
    const el = document.createElement('div');
    renderShareActions(el, () => 'x');
    el.querySelector<HTMLButtonElement>('button')!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector('.feedback')!.textContent).toMatch(/couldn't copy/i);
  });
});

describe('renderMetrics', () => {
  test('shows duration, switches and glare as plain text, no emoji', () => {
    const el = document.createElement('div');
    renderMetrics(el, { durationSec: 9900, switches: 1, glareSec: 1200 });
    expect(el.textContent).toBe('Duration2h 45mSide switches1 switchGlare warning20m low sun');
    expect(el.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  test('zero values read as None; plural switches', () => {
    const el = document.createElement('div');
    renderMetrics(el, { durationSec: 600, switches: 0, glareSec: 0 });
    expect(el.textContent).toBe('Duration10mSide switchesNoneGlare warningNone');
    renderMetrics(el, { durationSec: 600, switches: 3, glareSec: 0 });
    expect(el.textContent).toContain('3 switches');
  });
});

describe('formatStep', () => {
  test('numbers the loading step', () => {
    expect(formatStep(2, 3, 'Calculating route')).toBe('2/3 Calculating route…');
  });
});

describe('block selection', () => {
  test('a preview wins over the pin, and falls back to it', () => {
    const s = createBlockSelection();
    s.toggle(1);
    expect(s.active()).toBe(1);
    s.preview(2);
    expect(s.active()).toBe(2);
    s.preview(null);
    expect(s.active()).toBe(1);
  });

  test('toggling the pinned block unpins it, and a click ends the preview', () => {
    const s = createBlockSelection();
    s.preview(0);
    s.toggle(0);
    expect(s.active()).toBe(0);
    s.toggle(0);
    expect(s.active()).toBeNull();
  });

  test('notifies only on change, and unsubscribe works', () => {
    const s = createBlockSelection();
    const fn = vi.fn();
    const off = s.subscribe(fn);
    s.preview(1);
    s.preview(1);
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    s.preview(2);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

function block(sunSide: Block['sunSide'], minutes: number, startSec = 0): Block {
  return { sunSide, durationSec: minutes * 60, startSec, points: [], strong: false };
}

describe('timeline selection', () => {
  const blocks = [block('right', 60), block('left', 60, 3600)];

  test('hovering and pressing a row drives the shared selection and its styling', () => {
    const el = document.createElement('div');
    const selection = createBlockSelection();
    renderTimeline(el, blocks, 'avoid', selection);
    const rows = [...el.querySelectorAll<HTMLButtonElement>('.row-button')];

    rows[1]!.dispatchEvent(new Event('mouseenter'));
    expect(selection.active()).toBe(1);
    expect(el.querySelectorAll('.seg')[1]!.classList.contains('active')).toBe(true);
    expect(el.querySelectorAll('li')[1]!.classList.contains('active')).toBe(true);

    rows[1]!.click();
    expect(rows[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(rows[0]!.getAttribute('aria-pressed')).toBe('false');
  });

  test('keyboard focus previews a block', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const selection = createBlockSelection();
    renderTimeline(el, blocks, 'avoid', selection);
    el.querySelectorAll<HTMLButtonElement>('.row-button')[0]!.focus();
    expect(selection.active()).toBe(0);
    el.remove();
  });

  test('re-rendering (mode switch) does not stack subscriptions', () => {
    const el = document.createElement('div');
    const selection = createBlockSelection();
    renderTimeline(el, blocks, 'avoid', selection);
    renderTimeline(el, blocks, 'seek', selection);
    const letters = [...el.querySelectorAll('.timeline-rows .letter')].map((n) => n.textContent);
    expect(letters).toEqual(['R', 'L']); // seek flips the seat
    selection.toggle(0);
    expect(el.querySelectorAll('.row-button[aria-pressed="true"]')).toHaveLength(1);
  });
});

describe('sun readout', () => {
  const sun = (relative: number, elevation: number): BlockSun => ({
    at: { lat: 0, lon: 0 },
    heading: 0,
    azimuth: 0,
    elevation,
    relative,
  });

  test('describes side, angle and elevation', () => {
    expect(describeSun(sun(62, 24))).toBe(
      'Sun 62° to the right of your heading, 24° above the horizon.',
    );
    expect(describeSun(sun(-100, 10))).toContain('to the left');
    expect(describeSun(sun(2, 10))).toContain('directly ahead');
    expect(describeSun(sun(179, 10))).toContain('directly behind');
    expect(describeSun(sun(50, -3))).toBe('Sun is below the horizon.');
    expect(describeSun(null)).toMatch(/no position data/i);
  });

  test('follows the selection and is a live region', () => {
    const el = document.createElement('p');
    const selection = createBlockSelection();
    renderSunReadout(el, [block('right', 60)], [sun(62, 24)], selection);
    expect(el.textContent).toMatch(/hover or select/i);
    expect(el.getAttribute('aria-live')).toBe('polite');
    selection.preview(0);
    expect(el.textContent).toBe(
      '0:00–1:00. Sun 62° to the right of your heading, 24° above the horizon.',
    );
    selection.preview(null);
    expect(el.textContent).toMatch(/hover or select/i);
  });
});

describe('form additions', () => {
  afterEach(() => document.body.replaceChildren());

  function setup() {
    const container = document.createElement('div');
    document.body.append(container);
    const onModeChange = vi.fn();
    const handle = initForm(container, vi.fn(), onModeChange);
    return {
      container,
      handle,
      onModeChange,
      when: whenControls(container),
      chip: (text: string) =>
        [...container.querySelectorAll<HTMLButtonElement>('.presets .chip')].find(
          (b) => b.textContent === text,
        )!,
    };
  }

  test('preset chips fill the departure time', () => {
    vi.useFakeTimers({ now: new Date('2026-06-21T10:00:00Z'), toFake: ['Date'] });
    const ui = setup();
    ui.chip('Now').click();
    expect(ui.when.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    const now = ui.when.value;
    ui.chip('+30m').click();
    expect(ui.when.value).not.toBe(now);
    ui.chip('Tomorrow 8 AM').click();
    expect(ui.when.value).toMatch(/T08:00$/);
    vi.useRealTimers();
  });

  test('the departure hint says the time is at the starting point', () => {
    const ui = setup();
    expect(ui.container.querySelector('.hint')!.textContent).toMatch(/starting point/i);
  });

  test('changing the mode is reported without submitting', () => {
    const ui = setup();
    ui.container.querySelector<HTMLInputElement>('input[value="seek"]')!.click();
    expect(ui.onModeChange).toHaveBeenCalledWith('seek');
    ui.container.querySelector<HTMLInputElement>('input[value="avoid"]')!.click();
    expect(ui.onModeChange).toHaveBeenLastCalledWith('avoid');
  });

  test('the mode radios form a labelled group', () => {
    const ui = setup();
    expect(
      ui.container.querySelector('[role="radiogroup"]')!.getAttribute('aria-label'),
    ).toBeTruthy();
  });

  test('swapping announces the result to screen readers', () => {
    const ui = setup();
    const [from, to] = ui.container.querySelectorAll<HTMLInputElement>('[role="combobox"]');
    from!.value = 'Madrid';
    to!.value = 'Zaragoza';
    ui.container.querySelector<HTMLButtonElement>('.swap-button')!.click();
    const notice = ui.container.querySelector('.sr-only[aria-live="polite"]')!;
    expect(notice.textContent).toBe('Swapped. From: Zaragoza. To: Madrid.');
  });

  test('setValues fills the form, including mode', () => {
    const ui = setup();
    ui.handle.setValues({
      from: 'A place',
      to: 'B place',
      fromPlace: { lat: 1, lon: 2, displayName: 'A place' },
      toPlace: undefined,
      departureLocal: '2026-09-28T14:30',
      mode: 'seek',
    });
    expect(ui.when.value).toBe('2026-09-28T14:30');
    expect(ui.container.querySelector<HTMLInputElement>('input[value="seek"]')!.checked).toBe(true);
    expect(ui.container.querySelector<HTMLInputElement>('[aria-label="From"]')!.value).toBe(
      'A place',
    );
  });

  test('busy disables the preset chips too', () => {
    const ui = setup();
    ui.handle.setBusy(true);
    expect(ui.chip('Now').disabled).toBe(true);
  });
});
