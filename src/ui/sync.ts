// Shared "which block is selected" state, so the timeline and the map highlight the same block.
// Hover/focus previews a block; click/press pins it. A preview wins over the pin while it lasts.

export type BlockSelection = {
  /** The block to highlight: the preview if there is one, else the pinned block. */
  active(): number | null;
  pinned(): number | null;
  preview(index: number | null): void;
  toggle(index: number): void;
  /** Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

export function createBlockSelection(): BlockSelection {
  let hovered: number | null = null;
  let pinned: number | null = null;
  const listeners = new Set<() => void>();

  const update = (nextHovered: number | null, nextPinned: number | null) => {
    if (nextHovered === hovered && nextPinned === pinned) return;
    hovered = nextHovered;
    pinned = nextPinned;
    listeners.forEach((fn) => fn());
  };

  return {
    active: () => hovered ?? pinned,
    pinned: () => pinned,
    preview: (index) => update(index, pinned),
    // A click also ends the preview: on touch screens no "mouse leave" ever follows a tap.
    toggle: (index) => update(null, pinned === index ? null : index),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
