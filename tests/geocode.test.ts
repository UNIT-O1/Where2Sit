// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  GEOCODE_DEBOUNCE_MS,
  GEOCODE_MIN_QUERY_LENGTH,
  NOMINATIM_MIN_INTERVAL_MS,
} from '../src/config';
import { clearGeocodeCache, createSuggester, geocode } from '../src/services/geocode';
import { HttpError } from '../src/services/http';
import NOMINATIM_ZARAGOZA from './fixtures/nominatim-zaragoza.json';
import PHOTON_EMPTY from './fixtures/photon-empty.json';
import PHOTON_ZARAGOZA from './fixtures/photon-zaragoza.json';
import { calledUrls, deferred, mockFetch } from './mockFetch';

// Nominatim request spacing is module state keyed to the clock, so each test starts an hour later.
let clock = Date.UTC(2030, 0, 1);
beforeEach(() => {
  clearGeocodeCache();
  vi.useFakeTimers();
  vi.setSystemTime((clock += 3_600_000));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const feature = (properties: Record<string, unknown>, coordinates: unknown = [10, 20]) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties,
});
const collection = (...features: unknown[]) => ({ type: 'FeatureCollection', features });

describe('geocode (Photon)', () => {
  test('parses a real response into a headline, a secondary line and coordinates', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const results = await geocode('Zaragoza');
    expect(results[0]).toEqual({
      lat: expect.closeTo(41.65, 1),
      lon: expect.closeTo(-0.88, 1),
      name: 'Zaragoza',
      detail: 'Aragón, España',
      displayName: 'Zaragoza, Aragón, España',
    });

    const url = calledUrls(fetch)[0]!;
    expect(url.origin).toBe('https://photon.komoot.io');
    expect(url.pathname).toBe('/api/');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'zaragoza', limit: '5' });
  });

  test('places that would read the same are shown once', async () => {
    mockFetch({ body: PHOTON_ZARAGOZA }); // city, municipality and province all read "Zaragoza, Aragón, España"
    const names = (await geocode('Zaragoza')).map((p) => p.displayName);
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter((n) => n === 'Zaragoza, Aragón, España')).toHaveLength(1);
    expect(names.some((n) => n.includes('Colombia'))).toBe(true);
  });

  test('an address without a name uses the street and number as the headline', async () => {
    mockFetch({
      body: collection(
        feature({ street: 'Downing Street', housenumber: '10', city: 'London', country: 'UK' }),
      ),
    });
    await expect(geocode('10 downing st')).resolves.toMatchObject([
      {
        name: 'Downing Street 10',
        detail: 'London, UK',
        displayName: 'Downing Street 10, London, UK',
      },
    ]);
  });

  test('a named place on a street shows the street in its secondary line', async () => {
    mockFetch({
      body: collection(
        feature({ name: 'Cafe Roma', street: 'High Street', city: 'Leeds', country: 'UK' }),
      ),
    });
    await expect(geocode('cafe roma')).resolves.toMatchObject([
      { name: 'Cafe Roma', detail: 'High Street, Leeds, UK' },
    ]);
  });

  test('the secondary line is capped so it stays readable', async () => {
    mockFetch({
      body: collection(
        feature({ name: 'X', district: 'D', city: 'C', state: 'S', country: 'Land' }),
      ),
    });
    const [place] = await geocode('xxx');
    expect(place!.detail).toBe('D, C, S');
  });

  test('a location bias is sent, and results are cached per rounded bias', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    await geocode('Zaragoza', { bias: { lat: 40.4168, lon: -3.7038 } });
    await geocode('Zaragoza', { bias: { lat: 40.42, lon: -3.71 } }); // same ~11 km cell: cached
    await geocode('Zaragoza', { bias: { lat: 7.5, lon: -74.9 } }); // far away: searched again
    await geocode('Zaragoza'); // no bias: searched again
    expect(fetch).toHaveBeenCalledTimes(3);
    const first = calledUrls(fetch)[0]!;
    // Only a rounded copy of the position leaves the browser.
    expect(first.searchParams.get('lat')).toBe('40.4');
    expect(first.searchParams.get('lon')).toBe('-3.7');
    expect(calledUrls(fetch)[2]!.searchParams.has('lat')).toBe(false);
  });

  test('an unknown place gives an empty list, not an error', async () => {
    mockFetch({ body: PHOTON_EMPTY });
    await expect(geocode('qqzxqqzxnowhere')).resolves.toEqual([]);
  });

  test('a blank query makes no request', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    await expect(geocode('   ')).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('results are cached per normalised query', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    await geocode('Zaragoza');
    await geocode('  zaragoza ');
    await geocode('ZARAGOZA');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('a failed search is not cached', async () => {
    const fetch = mockFetch({ status: 403, text: 'blocked' }, { body: PHOTON_ZARAGOZA });
    await expect(geocode('Zaragoza')).rejects.toBeInstanceOf(HttpError);
    await expect(geocode('Zaragoza')).resolves.not.toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('malformed features are dropped', async () => {
    mockFetch({
      body: collection(
        feature({ name: 'bad coordinates' }, ['x', 1]),
        feature({ name: 'no coordinates' }, null),
        feature({}, [1, 2]), // nothing to call it
        feature({ name: 'Good' }, [-20.25, 10.5]),
      ),
    });
    await expect(geocode('Good')).resolves.toEqual([
      { lat: 10.5, lon: -20.25, name: 'Good', detail: '', displayName: 'Good' },
    ]);
  });

  test('a response that is not a feature collection is an error', async () => {
    mockFetch({ body: { error: 'nope' } });
    await expect(geocode('Zaragoza')).rejects.toMatchObject({ kind: 'invalid-json' });
  });
});

describe('geocode fallback to Nominatim', () => {
  const hosts = (fetch: ReturnType<typeof mockFetch>) => calledUrls(fetch).map((u) => u.hostname);

  test('typing never falls back: a Photon failure is just an error', async () => {
    const fetch = mockFetch({ status: 400, text: '' });
    await expect(geocode('Zaragoza')).rejects.toBeInstanceOf(HttpError);
    expect(hosts(fetch)).toEqual(['photon.komoot.io']);
  });

  test('an explicit search falls back when Photon is down', async () => {
    const fetch = mockFetch({ status: 400, text: '' }, { body: NOMINATIM_ZARAGOZA });
    const results = await geocode('Zaragoza', { fallback: true });
    expect(hosts(fetch)).toEqual(['photon.komoot.io', 'nominatim.openstreetmap.org']);
    expect(results[0]).toEqual({
      lat: expect.closeTo(41.69, 1),
      lon: expect.closeTo(-0.91, 1),
      displayName: expect.stringContaining('Zaragoza'),
    });
  });

  test('an explicit search falls back when Photon finds nothing', async () => {
    const fetch = mockFetch({ body: PHOTON_EMPTY }, { body: NOMINATIM_ZARAGOZA });
    await expect(geocode('Zaragoza', { fallback: true })).resolves.not.toHaveLength(0);
    expect(hosts(fetch)).toEqual(['photon.komoot.io', 'nominatim.openstreetmap.org']);
  });

  test('no fallback when Photon already found something', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    await geocode('Zaragoza', { fallback: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('Nominatim requests are spaced at least 1 s apart', async () => {
    const fetch = mockFetch((url) =>
      Promise.resolve(
        new Response(JSON.stringify(url.includes('photon') ? PHOTON_EMPTY : []), { status: 200 }),
      ),
    );
    const all = Promise.all(['Aaaa', 'Bbbb', 'Cccc'].map((q) => geocode(q, { fallback: true })));
    const nominatimCalls = () =>
      calledUrls(fetch).filter((u) => u.hostname.startsWith('nominatim'));

    await vi.advanceTimersByTimeAsync(0);
    expect(nominatimCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(NOMINATIM_MIN_INTERVAL_MS - 1);
    expect(nominatimCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(nominatimCalls()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(NOMINATIM_MIN_INTERVAL_MS);
    expect(nominatimCalls()).toHaveLength(3);
    await all;
  });
});

describe('createSuggester (debounced autocomplete)', () => {
  test(`waits ${GEOCODE_DEBOUNCE_MS} ms after the last keystroke`, async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const onResults = vi.fn();
    createSuggester(onResults).input('Zara');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS - 1);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onResults).toHaveBeenCalledWith('Zara', expect.any(Array));
  });

  test('typing restarts the wait, and only the final text is searched', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const onResults = vi.fn();
    const s = createSuggester(onResults);
    s.input('Zara');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS - 20);
    s.input('Zarag');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS - 20);
    s.input('Zaragoza');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(calledUrls(fetch)[0]!.searchParams.get('q')).toBe('zaragoza');
    expect(onResults).toHaveBeenCalledTimes(1);
    expect(onResults).toHaveBeenCalledWith('Zaragoza', expect.any(Array));
  });

  test(`fewer than ${GEOCODE_MIN_QUERY_LENGTH} characters never searches, and clears suggestions`, async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const onResults = vi.fn();
    const s = createSuggester(onResults);
    s.input('Za');
    s.input('  a  ');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS * 5);
    expect(fetch).not.toHaveBeenCalled();
    expect(onResults).toHaveBeenLastCalledWith('a', []);
  });

  test('shortening the text below the minimum cancels a pending search', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const s = createSuggester(vi.fn());
    s.input('Zara');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS / 2);
    s.input('Za');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS * 5);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('results for older text are ignored once newer text arrives', async () => {
    const slow = deferred(PHOTON_ZARAGOZA);
    mockFetch(slow.reply, { body: PHOTON_EMPTY });
    const onResults = vi.fn();
    const s = createSuggester(onResults);

    s.input('Zaragoza');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS); // first request in flight
    s.input('Qqzxqqzx');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    slow.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(onResults).toHaveBeenCalledTimes(1);
    expect(onResults).toHaveBeenCalledWith('Qqzxqqzx', []);
  });

  test('cancel() drops a pending search', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    const s = createSuggester(vi.fn());
    s.input('Zaragoza');
    s.cancel();
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS * 2);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('errors go to onError', async () => {
    mockFetch({ status: 403, text: '' });
    const onResults = vi.fn();
    const onError = vi.fn();
    createSuggester(onResults, onError).input('Zaragoza');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    expect(onError).toHaveBeenCalledWith(expect.any(HttpError));
    expect(onResults).not.toHaveBeenCalled();
  });

  test('getBias is asked at search time and sent along', async () => {
    const fetch = mockFetch({ body: PHOTON_ZARAGOZA });
    let bias = { lat: 1, lon: 2 };
    createSuggester(vi.fn(), undefined, { getBias: () => bias }).input('Zaragoza');
    bias = { lat: 40.4, lon: -3.7 }; // changed while waiting
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    expect(calledUrls(fetch)[0]!.searchParams.get('lat')).toBe('40.4');
  });
});

describe('createSuggester busy signal (drives the spinner)', () => {
  const busyLog = () => {
    const log: boolean[] = [];
    return { log, onBusy: (busy: boolean) => log.push(busy) };
  };

  test('busy from the keystroke until the results arrive', async () => {
    const slow = deferred(PHOTON_ZARAGOZA);
    mockFetch(slow.reply);
    const { log, onBusy } = busyLog();
    createSuggester(vi.fn(), undefined, { onBusy }).input('Zaragoza');
    expect(log.at(-1)).toBe(true);

    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS); // request now in flight
    expect(log.at(-1)).toBe(true);

    slow.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(log.at(-1)).toBe(false);
  });

  test('not busy for text too short to search', () => {
    const { log, onBusy } = busyLog();
    createSuggester(vi.fn(), undefined, { onBusy }).input('Za');
    expect(log).not.toContain(true);
  });

  test('cancel() and errors both end the busy state', async () => {
    mockFetch({ status: 403, text: '' });
    const first = busyLog();
    const s = createSuggester(vi.fn(), undefined, { onBusy: first.onBusy });
    s.input('Zaragoza');
    s.cancel();
    expect(first.log.at(-1)).toBe(false);

    const second = busyLog();
    createSuggester(vi.fn(), vi.fn(), { onBusy: second.onBusy }).input('Zaragoza');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    expect(second.log.at(-1)).toBe(false);
  });

  test('a superseded search does not switch the spinner off early', async () => {
    const slow = deferred(PHOTON_ZARAGOZA);
    mockFetch(slow.reply, { body: PHOTON_EMPTY });
    const { log, onBusy } = busyLog();
    const s = createSuggester(vi.fn(), undefined, { onBusy });

    s.input('Zaragoza');
    await vi.advanceTimersByTimeAsync(GEOCODE_DEBOUNCE_MS);
    s.input('Madrid'); // newer text: busy again
    slow.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(log.at(-1)).toBe(true); // the old answer is ignored and the spinner keeps turning
  });
});
