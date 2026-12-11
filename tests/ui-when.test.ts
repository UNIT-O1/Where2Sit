import { describe, expect, test } from 'vitest';
import { createWhenPicker } from '../src/ui/when';

describe('createWhenPicker', () => {
  test('uses a calendar date input and hour, minute and AM/PM dropdowns', () => {
    const picker = createWhenPicker('w');
    const selects = picker.element.querySelectorAll('select');
    expect(picker.dateInput.type).toBe('date');
    expect(picker.dateInput.id).toBe('w');
    expect(selects).toHaveLength(3);
    expect(selects[0]!.options).toHaveLength(12);
    expect(selects[1]!.options).toHaveLength(60);
    expect([...selects[2]!.options].map((o) => o.value)).toEqual(['AM', 'PM']);
  });

  test('round-trips a local datetime and is empty without a date', () => {
    const picker = createWhenPicker('w');
    expect(picker.getValue()).toBe('');
    picker.setValue('2026-09-28T14:05');
    expect(picker.getValue()).toBe('2026-09-28T14:05');
  });

  test('reads 12-hour dropdowns as 24-hour values around noon and midnight', () => {
    const picker = createWhenPicker('w');
    for (const value of [
      '2026-01-01T00:30',
      '2026-01-01T12:00',
      '2026-01-01T12:45',
      '2026-01-01T13:00',
      '2026-01-01T23:59',
    ]) {
      picker.setValue(value);
      expect(picker.getValue()).toBe(value);
    }
    picker.setValue('2026-01-01T00:30');
    const [hour, , period] = picker.element.querySelectorAll('select');
    expect([hour!.value, period!.value]).toEqual(['12', 'AM']);
  });

  test('disables every control together', () => {
    const picker = createWhenPicker('w');
    picker.setDisabled(true);
    expect(
      [...picker.element.querySelectorAll('input,select')].every(
        (e) => (e as HTMLInputElement).disabled,
      ),
    ).toBe(true);
  });
});
