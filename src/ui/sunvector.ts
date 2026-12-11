// Text readout for the selected block: where the sun is relative to the vehicle heading.
// The same facts are drawn on the map (ui/map.ts), so nothing depends on seeing the map.
import type { BlockSun } from '../core/sunvector';
import type { Block } from '../core/types';
import { formatElapsed } from './format';
import type { BlockSelection } from './sync';

const PROMPT = 'Hover or select a block to see where the sun is.';

/** Within this many degrees of the heading, "directly ahead/behind" reads better than "2° right". */
const DIRECT_DEG = 5;

export function describeSun(sun: BlockSun | null): string {
  if (!sun) return 'No position data for this block.';
  if (sun.elevation <= 0) return 'Sun is below the horizon.';

  const elevation = `${Math.round(sun.elevation)}° above the horizon`;
  const off = Math.abs(sun.relative);
  if (off < DIRECT_DEG) return `Sun directly ahead, ${elevation}.`;
  if (off > 180 - DIRECT_DEG) return `Sun directly behind, ${elevation}.`;
  const side = sun.relative > 0 ? 'right' : 'left';
  return `Sun ${Math.round(off)}° to the ${side} of your heading, ${elevation}.`;
}

/** Keeps the readout in step with the selection. Call once per result. */
export function renderSunReadout(
  container: HTMLElement,
  blocks: Block[],
  suns: (BlockSun | null)[],
  selection: BlockSelection,
): void {
  container.className = 'sun-readout';
  container.setAttribute('aria-live', 'polite');

  const update = () => {
    const i = selection.active();
    const block = i === null ? undefined : blocks[i];
    if (i === null || !block) {
      container.textContent = PROMPT;
      return;
    }
    const start = formatElapsed(block.startSec);
    const end = formatElapsed(block.startSec + block.durationSec);
    container.textContent = `${start}–${end}. ${describeSun(suns[i] ?? null)}`;
  };
  selection.subscribe(update);
  update();
}
