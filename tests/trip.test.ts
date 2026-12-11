import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { clearGeocodeCache } from '../src/services/geocode';
import { clearHttpCache } from '../src/services/http';
import { PlaceNotFoundError, planTrip, type TripInput } from '../src/trip';
import CITY from './fixtures/osrm-city-london.json';
import PHOTON_EMPTY from './fixtures/photon-empty.json';
import { calledUrls, mockFetch } from './mockFetch';

const coords = CITY.routes[0]!.legs.flatMap((l) => l.steps).flatMap((s) => s.geometry.coordinates);
const START = { lat: coords[0]![1]!, lon: coords[0]![0]!, displayName: "King's Cross" };
const END = { lat: coords.at(-1)![1]!, lon: coords.at(-1)![0]!, displayName: 'Westminster' };

const input = (over: Partial<TripInput> = {}): TripInput => ({
  from: START.displayName,
  to: END.displayName,
  fromPlace: START,
  toPlace: END,
  departureLocal: '2026-06-21T09:00',
  mode: 'avoid',
  ...over,
});

beforeEach(() => {
  clearHttpCache();
  clearGeocodeCache();
});
afterEach(() => vi.unstubAllGlobals());

describe('planTrip', () => {
  test('runs the whole pipeline and reports the three stages in order', async () => {
    const fetch = mockFetch({ body: CITY });
    const stages: [number, string][] = [];
    const data = await planTrip(input(), (step, label) => void stages.push([step, label]));

    expect(stages.map(([step]) => step)).toEqual([1, 2, 3]);
    expect(data.blocks.length).toBeGreaterThan(0);
    expect(data.totalSec).toBeCloseTo(CITY.routes[0]!.duration, 0);
    expect(data.suns).toHaveLength(data.blocks.length);
    expect(data.usedDeviceZone).toBe(false);
    // Both places were picked from the list, so only the route was requested.
    expect(calledUrls(fetch).map((u) => u.hostname)).toEqual(['router.project-osrm.org']);
  });

  test('waits for an async progress callback before the next stage', async () => {
    mockFetch({ body: CITY });
    const order: string[] = [];
    await planTrip(input(), async (step) => {
      order.push(`start ${step}`);
      await Promise.resolve();
      order.push(`end ${step}`);
    });
    expect(order).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3']);
  });

  test('a typed place that cannot be found stops before any route request', async () => {
    const fetch = mockFetch({ body: PHOTON_EMPTY }, { body: [] }); // Photon, then the Nominatim fallback
    await expect(planTrip(input({ fromPlace: undefined, from: 'zzzzqx' }))).rejects.toThrow(
      PlaceNotFoundError,
    );
    expect(calledUrls(fetch).map((u) => u.hostname)).toEqual([
      'photon.komoot.io',
      'nominatim.openstreetmap.org',
    ]);
  });

  test('a typed destination is searched near the start, then routed', async () => {
    const photon = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [END.lon, END.lat] },
          properties: { name: 'Westminster', country: 'UK' },
        },
      ],
    };
    const fetch = mockFetch({ body: photon }, { body: CITY });
    const data = await planTrip(input({ toPlace: undefined, to: 'westminster' }));
    const [search, route] = calledUrls(fetch);
    expect(search!.hostname).toBe('photon.komoot.io');
    expect(search!.searchParams.get('lat')).toBe(START.lat.toFixed(1));
    expect(route!.hostname).toBe('router.project-osrm.org');
    expect(data.to.displayName).toBe('Westminster, UK');
  });

  test('the second place is not searched when the first is not found', async () => {
    const fetch = mockFetch({ body: PHOTON_EMPTY }, { body: [] });
    await expect(
      planTrip(input({ fromPlace: undefined, toPlace: undefined, from: 'zzzzqx', to: 'qqqqzz' })),
    ).rejects.toMatchObject({ place: 'zzzzqx' });
    expect(calledUrls(fetch).every((u) => u.searchParams.get('q') === 'zzzzqx')).toBe(true);
  });
});
