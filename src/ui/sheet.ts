// The bottom sheet's behaviour: three states (form, result, collapsed) and dragging between them.
import {
  MAP_FIT_PADDING_PX,
  SHEET_COMPACT_MAX_PX,
  SHEET_COMPACT_MIN_PX,
  SHEET_COMPACT_VIEWPORT_SHARE,
  SHEET_DRAG_MIN_PX,
  SHEET_RESULT_MAX_PX,
  SHEET_RESULT_MIN_PX,
  SHEET_RESULT_VIEWPORT_SHARE,
  SHEET_TOP_GAP_PX,
} from '../config';
import type { SheetParts } from './layout';

export type SheetState = 'input' | 'result' | 'compact';

export type SheetHooks = {
  hasResult(): boolean;
  /** Text for the collapsed sheet. Only asked for while there is a result. */
  summaryText(): string;
  /** Re-fits the route on the map into the area the sheet leaves free, as [x, y] paddings. */
  fitRoute(paddingTopLeft: [number, number], paddingBottomRight: [number, number]): void;
};

export type Sheet = {
  setState(next: SheetState): void;
  state(): SheetState;
  /** Re-reads the collapsed-sheet text (the avoid/seek mode changed). */
  updateSummary(): void;
};

const clampedHeight = (share: number, min: number, max: number) =>
  Math.min(max, Math.max(min, window.innerHeight * share));

const resultHeight = () =>
  clampedHeight(SHEET_RESULT_VIEWPORT_SHARE, SHEET_RESULT_MIN_PX, SHEET_RESULT_MAX_PX);
const compactHeight = () =>
  clampedHeight(SHEET_COMPACT_VIEWPORT_SHARE, SHEET_COMPACT_MIN_PX, SHEET_COMPACT_MAX_PX);

export function createSheet(parts: SheetParts, hooks: SheetHooks): Sheet {
  const { sheet, handle, compactSummary, formContainer, result } = parts;
  let state: SheetState = 'input';

  const updateSummary = () => {
    if (hooks.hasResult()) compactSummary.textContent = hooks.summaryText();
  };

  const setState = (next: SheetState) => {
    state = next;
    sheet.dataset.state = next;
    const targetHeight = next === 'compact' ? compactHeight() : resultHeight();
    sheet.style.height = next === 'input' ? 'auto' : `${targetHeight}px`;
    formContainer.hidden = next !== 'input';
    result.hidden = next !== 'result';
    compactSummary.hidden = next !== 'compact';

    const height = next === 'input' ? sheet.getBoundingClientRect().height : targetHeight;
    document.documentElement.style.setProperty('--sheet-h', `${height}px`);

    if (!hooks.hasResult()) return;
    updateSummary();
    hooks.fitRoute([0, MAP_FIT_PADDING_PX], [0, height + MAP_FIT_PADDING_PX]);
  };

  /** The snap point nearest to a dragged height. Without a result there is nothing to snap to. */
  const snapTo = (height: number): SheetState => {
    if (!hooks.hasResult()) return 'input';
    return Math.abs(height - compactHeight()) < Math.abs(height - resultHeight())
      ? 'compact'
      : 'result';
  };

  let pointerId: number | null = null;
  let startY = 0;
  let startHeight = 0;

  const endDrag = () => {
    if (pointerId === null) return;
    pointerId = null;
    sheet.classList.remove('dragging');
    sheet.style.transition = '';
    setState(snapTo(sheet.getBoundingClientRect().height));
  };

  handle.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerId = event.pointerId;
    startY = event.clientY;
    startHeight = sheet.getBoundingClientRect().height;
    sheet.classList.add('dragging');
    sheet.style.transition = 'none';
    sheet.setPointerCapture(event.pointerId);
  });

  sheet.addEventListener('pointermove', (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    const wanted = startHeight + (startY - event.clientY);
    const tallest = window.innerHeight - SHEET_TOP_GAP_PX;
    sheet.style.height = `${Math.min(tallest, Math.max(SHEET_DRAG_MIN_PX, wanted))}px`;
  });
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  compactSummary.addEventListener('click', () => setState('result'));

  // Heights are in pixels, so turning the phone sideways needs them recomputed. Height-only
  // changes (the mobile address bar sliding away) are ignored: they would refit the map mid-scroll.
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    setState(state);
  });

  return { setState, state: () => state, updateSummary };
}
