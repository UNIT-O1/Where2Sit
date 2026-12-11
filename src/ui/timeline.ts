// Timeline of side changes: letters (L/R/-) plus fill pattern, not colour alone. Whitepaper 6.4, 6.6.
// With a selection, hovering/focusing a block previews it and pressing pins it (shared with the map).
import { oppositeSide, seatForMode, type SunMode } from '../core/summary';
import type { Block } from '../core/types';
import { formatDuration, formatElapsed } from './format';
import type { BlockSelection } from './sync';

type Letter = 'L' | 'R' | '–'; // – = either

// Below this share of the bar's width, a letter would be unreadable; the row list underneath
// always has the full text regardless.
const MIN_LABEL_SHARE = 0.06;

// Re-rendering the same container (mode switch) must not leave the old subscription behind.
const subscriptions = new WeakMap<HTMLElement, () => void>();

function letterFor(block: Block, mode: SunMode): Letter {
  if (block.sunSide !== 'left' && block.sunSide !== 'right') return '–';
  const seat = seatForMode(oppositeSide(block.sunSide), mode);
  return seat === 'left' ? 'L' : 'R';
}

export function renderTimeline(
  container: HTMLElement,
  blocks: Block[],
  mode: SunMode,
  selection?: BlockSelection,
): void {
  subscriptions.get(container)?.();
  subscriptions.delete(container);
  container.replaceChildren();

  const heading = document.createElement('h2');
  heading.textContent = 'Timeline';
  container.append(heading);

  const totalSec = blocks.reduce((a, b) => a + b.durationSec, 0);
  if (totalSec === 0 || blocks.length === 0) return;

  const segs: HTMLElement[] = [];
  const items: HTMLElement[] = [];
  const buttons: HTMLButtonElement[] = [];

  const bar = document.createElement('div');
  bar.className = 'timeline-bar';
  bar.setAttribute('aria-hidden', 'true'); // decorative; the rows below carry the information

  blocks.forEach((b, i) => {
    const share = b.durationSec / totalSec;
    const seg = document.createElement('span');
    const letter = letterFor(b, mode);
    seg.className = `seg ${fillClass(b)}${seatClass(letter)}`;
    seg.style.width = `${share * 100}%`;
    if (share >= MIN_LABEL_SHARE) seg.textContent = letter;
    if (selection) bindPointer(seg, i, selection);
    segs.push(seg);
    bar.append(seg);
  });
  container.append(bar);

  const legend = document.createElement('p');
  legend.className = 'legend';
  legend.append(
    span('L = sit left (/ stripes)'),
    span('R = sit right (\\ stripes)'),
    span('– = either (plain)'),
    span('Bar underneath = strong glare'),
  );
  container.append(legend);

  const rows = document.createElement('ul');
  rows.className = 'timeline-rows';
  blocks.forEach((b, i) => {
    const li = document.createElement('li');
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'row-button';
    row.setAttribute('aria-pressed', 'false');

    const time = document.createElement('span');
    time.className = 'mono';
    time.textContent = formatElapsed(b.startSec);
    const letter = document.createElement('span');
    letter.className = 'letter';
    letter.textContent = letterFor(b, mode);
    const duration = document.createElement('span');
    duration.className = 'mono';
    duration.textContent = formatDuration(b.durationSec);
    row.append(time, letter, duration);
    if (b.strong) {
      const glare = document.createElement('span');
      glare.className = 'glare';
      glare.textContent = 'Low sun, strong glare';
      row.append(glare);
    }

    if (selection) {
      bindPointer(row, i, selection);
      row.addEventListener('focus', () => selection.preview(i));
      row.addEventListener('blur', () => selection.preview(null));
    }
    li.append(row);
    items.push(li);
    buttons.push(row);
    rows.append(li);
  });
  container.append(rows);

  if (selection) {
    const sync = () => {
      const active = selection.active();
      const pinned = selection.pinned();
      blocks.forEach((_, i) => {
        segs[i]!.classList.toggle('active', i === active);
        items[i]!.classList.toggle('active', i === active);
        buttons[i]!.setAttribute('aria-pressed', String(i === pinned));
      });
    };
    subscriptions.set(container, selection.subscribe(sync));
    sync();
  }
}

function bindPointer(el: HTMLElement, index: number, selection: BlockSelection): void {
  el.addEventListener('mouseenter', () => selection.preview(index));
  el.addEventListener('mouseleave', () => selection.preview(null));
  el.addEventListener('click', () => selection.toggle(index));
}

function fillClass(b: Block): string {
  if (b.sunSide !== 'left' && b.sunSide !== 'right') return 'fill-empty';
  return b.strong ? 'fill-strong' : 'fill-side';
}

// Stripe direction repeats the letter for segments too narrow to hold it (see styles.css).
function seatClass(letter: Letter): string {
  if (letter === 'L') return ' seat-left';
  if (letter === 'R') return ' seat-right';
  return '';
}

function span(text: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.textContent = text;
  return el;
}
