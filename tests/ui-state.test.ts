import { describe, expect, test, vi } from 'vitest';
import { renderState } from '../src/ui/state';

describe('renderState', () => {
  test('the empty prompt is plain text with no alert role and no retry', () => {
    const el = document.createElement('div');
    renderState(el, { kind: 'empty', text: 'Enter a trip.' });
    expect(el.hidden).toBe(false);
    expect(el.textContent).toBe('Enter a trip.');
    expect(el.getAttribute('role')).toBeNull();
    expect(el.querySelector('button')).toBeNull();
  });

  test('an error is announced and offers a retry that calls back', () => {
    const el = document.createElement('div');
    const onRetry = vi.fn();
    renderState(el, { kind: 'error', text: 'Service unavailable.', onRetry });
    expect(el.getAttribute('role')).toBe('alert');
    const retry = el.querySelector('button')!;
    expect(retry.textContent).toBe('Try again');
    retry.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  test('an error without a retry callback shows no button', () => {
    const el = document.createElement('div');
    renderState(el, { kind: 'partial', text: "Couldn't find that place." });
    expect(el.querySelector('button')).toBeNull();
  });

  test('null clears and hides it, and a later message replaces the old one', () => {
    const el = document.createElement('div');
    renderState(el, { kind: 'error', text: 'Oops.', onRetry: () => {} });
    renderState(el, null);
    expect(el.hidden).toBe(true);
    expect(el.textContent).toBe('');
    expect(el.getAttribute('role')).toBeNull();
    renderState(el, { kind: 'empty', text: 'Hello.' });
    expect(el.className).toBe('state state-empty');
  });
});
