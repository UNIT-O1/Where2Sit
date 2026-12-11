import { afterEach, describe, expect, test, vi } from 'vitest';
import { LOCATE_MAX_AGE_MS, LOCATE_TIMEOUT_MS } from '../src/config';
import { locateUser } from '../src/ui/location';

function stubGeolocation(getCurrentPosition: Geolocation['getCurrentPosition']) {
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('locateUser', () => {
  test('resolves with the position the browser reports', async () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback) =>
      ok({ coords: { latitude: 41.65, longitude: -0.88 } } as GeolocationPosition),
    );
    stubGeolocation(getCurrentPosition);
    await expect(locateUser()).resolves.toEqual({ lat: 41.65, lon: -0.88 });
    expect(getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), {
      timeout: LOCATE_TIMEOUT_MS,
      maximumAge: LOCATE_MAX_AGE_MS,
    });
  });

  test('null when the user says no or the lookup fails', async () => {
    stubGeolocation((_ok, fail) =>
      fail?.({ code: 1, message: 'denied' } as GeolocationPositionError),
    );
    await expect(locateUser()).resolves.toBeNull();
  });

  test('null when the browser has no geolocation at all', async () => {
    await expect(locateUser()).resolves.toBeNull();
  });
});
