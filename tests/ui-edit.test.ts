import { describe, expect, test, vi } from 'vitest';
import { renderEditAction } from '../src/ui/edit';

describe('renderEditAction', () => {
  test('renders one back-arrow button, named Edit trip, that calls back', () => {
    const el = document.createElement('div');
    const onEdit = vi.fn();
    renderEditAction(el, onEdit);
    const buttons = el.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.textContent).toBe('');
    expect(buttons[0]!.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(buttons[0]!.getAttribute('aria-label')).toBe('Edit trip');
    buttons[0]!.click();
    expect(onEdit).toHaveBeenCalledOnce();
  });

  test('rendering again does not stack buttons', () => {
    const el = document.createElement('div');
    renderEditAction(el, () => {});
    renderEditAction(el, () => {});
    expect(el.querySelectorAll('button')).toHaveLength(1);
  });
});
