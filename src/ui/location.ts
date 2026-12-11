// Asks the browser where the user is, once. The position is used to open the map there and to rank
// place search results nearby. It stays in the browser: only a rounded copy is sent with a search.
import { LOCATE_MAX_AGE_MS, LOCATE_TIMEOUT_MS } from '../config';
import type { LatLon } from '../core/types';

/** Null when the user says no, the device can't tell, or it takes too long. */
export function locateUser(): Promise<LatLon | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      () => resolve(null),
      { timeout: LOCATE_TIMEOUT_MS, maximumAge: LOCATE_MAX_AGE_MS },
    );
  });
}
