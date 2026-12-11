// URL-hash state and the Copy link / Print actions. Whitepaper 5.7.
// Format: #f=lat,lon&t=lat,lon&d=ISO&m=avoid   (d is the origin-local departure, as typed).
import { SHARE_COORD_DECIMALS, SHARE_FEEDBACK_MS } from '../config';
import type { SunMode } from '../core/summary';
import type { LatLon } from '../core/types';
import { isLocalDateTime } from '../core/tz';

export type ShareState = {
  from: LatLon;
  to: LatLon;
  departureLocal: string;
  mode: SunMode;
};

export function encodeTripToHash(trip: ShareState): string {
  const coord = (p: LatLon) =>
    `${p.lat.toFixed(SHARE_COORD_DECIMALS)},${p.lon.toFixed(SHARE_COORD_DECIMALS)}`;
  return `#f=${coord(trip.from)}&t=${coord(trip.to)}&d=${trip.departureLocal}&m=${trip.mode}`;
}

/** Null if the hash isn't a complete, valid trip. A missing or unknown mode falls back to avoid. */
export function decodeTripFromHash(hash: string): ShareState | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const from = parseLatLon(params.get('f'));
  const to = parseLatLon(params.get('t'));
  const departureLocal = params.get('d');
  if (!from || !to || !departureLocal || !isLocalDateTime(departureLocal)) return null;
  return { from, to, departureLocal, mode: params.get('m') === 'seek' ? 'seek' : 'avoid' };
}

const NUMBER = /^-?\d+(\.\d+)?$/;

function parseLatLon(value: string | null): LatLon | null {
  const parts = value?.split(',');
  if (!parts || parts.length !== 2 || !parts.every((p) => NUMBER.test(p))) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/** Keeps the address bar in step with the trip on screen (no new history entry). */
export function syncHash(trip: ShareState): void {
  try {
    history.replaceState(null, '', encodeTripToHash(trip));
  } catch {
    // Some sandboxed contexts forbid it; the Copy link button still works.
  }
}

export function shareUrl(trip: ShareState): string {
  return new URL(encodeTripToHash(trip), location.href).href;
}

/** "Copy link" and "Print" buttons, with a short text confirmation instead of a toast. */
export function renderShareActions(container: HTMLElement, getUrl: () => string): void {
  container.replaceChildren();
  container.className = 'actions';

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'chip';
  copy.textContent = 'Copy link';

  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'chip';
  print.textContent = 'Print';
  print.addEventListener('click', () => window.print());

  const feedback = document.createElement('span');
  feedback.className = 'feedback';
  feedback.setAttribute('aria-live', 'polite');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const say = (text: string) => {
    feedback.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => (feedback.textContent = ''), SHARE_FEEDBACK_MS);
  };

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getUrl());
      say('Link copied to clipboard');
    } catch {
      say("Couldn't copy. The link is in the address bar.");
    }
  });

  container.append(copy, print, feedback);
}
