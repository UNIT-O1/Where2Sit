// Resolves the departure instant from an origin-local wall-clock time. Whitepaper 4.9, A13.
import tzlookup from 'tz-lookup';
import { DEPARTURE_PRESET_SOON_MIN, DEPARTURE_PRESET_TOMORROW_HOUR } from '../config';
import type { LatLon } from './types';

export type DepartureInstant = {
  utc: Date;
  timeZone: string;
  /** True if the origin zone couldn't be found and the device zone was used (UI shows a notice). */
  usedDeviceZone: boolean;
};

const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** True for a datetime-local value ("YYYY-MM-DDTHH:mm[:ss]"). */
export function isLocalDateTime(value: string): boolean {
  return LOCAL_DATETIME.test(value);
}

export type DeparturePreset = 'now' | 'soon' | 'tomorrow';

/**
 * A datetime-local value for a departure preset, read on the clock of the origin's zone (A13:
 * departure time is origin-local). Falls back to the device zone when the origin is unknown.
 */
export function departurePreset(preset: DeparturePreset, now: Date, origin?: LatLon): string {
  const { timeZone } = resolveZone(origin);
  if (preset === 'tomorrow') {
    const p = zonedParts(timeZone, now.getTime());
    const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1)); // Date.UTC carries month ends
    return formatLocal(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
      DEPARTURE_PRESET_TOMORROW_HOUR,
      0,
    );
  }
  const at = preset === 'soon' ? now.getTime() + DEPARTURE_PRESET_SOON_MIN * 60_000 : now.getTime();
  const p = zonedParts(timeZone, at);
  return formatLocal(p.year, p.month, p.day, p.hour, p.minute);
}

function formatLocal(y: number, mo: number, d: number, h: number, mi: number): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return `${pad(y, 4)}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}`;
}

function resolveZone(origin: LatLon | undefined): { timeZone: string; usedDeviceZone: boolean } {
  if (origin) {
    try {
      return { timeZone: tzlookup(origin.lat, origin.lon), usedDeviceZone: false };
    } catch {
      // fall through to the device zone
    }
  }
  return { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, usedDeviceZone: true };
}

/** localDateTime is a datetime-local value ("YYYY-MM-DDTHH:mm[:ss]") at the origin's zone. */
export function originLocalToUtc(origin: LatLon, localDateTime: string): DepartureInstant {
  const m = LOCAL_DATETIME.exec(localDateTime);
  if (!m) throw new Error(`Invalid local date-time: "${localDateTime}"`);
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0)) as number[];

  const { timeZone, usedDeviceZone } = resolveZone(origin);

  // Treat the wall-clock time as if it were UTC, then subtract the zone's offset. The second
  // pass uses the offset at the corrected instant, which fixes guesses that straddle a DST change.
  const wallAsUtc = Date.UTC(y!, mo! - 1, d!, h!, mi!, s!);
  let utc = wallAsUtc - offsetMs(timeZone, wallAsUtc);
  utc = wallAsUtc - offsetMs(timeZone, utc);

  return { utc: new Date(utc), timeZone, usedDeviceZone };
}

/** Offset of timeZone from UTC at the given instant, in ms (e.g. +3_600_000 for UTC+1). */
function offsetMs(timeZone: string, instant: number): number {
  const p = zonedParts(timeZone, instant);
  const local = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return local - Math.floor(instant / 1000) * 1000;
}

/** Wall-clock fields of an instant as seen in timeZone. */
function zonedParts(timeZone: string, instant: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}
