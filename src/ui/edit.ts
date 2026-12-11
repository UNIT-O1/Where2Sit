// Back arrow in the result: takes the user back to the form with their trip still filled in.

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A drawn chevron, so its size and weight don't depend on the font. */
function chevronLeft(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M15 4.5 7.5 12l7.5 7.5');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.75');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export function renderEditAction(container: HTMLElement, onEdit: () => void): void {
  container.replaceChildren();
  container.className = 'edit-action';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'back-button';
  button.setAttribute('aria-label', 'Edit trip');
  button.append(chevronLeft());
  button.addEventListener('click', onEdit);
  container.append(button);
}
