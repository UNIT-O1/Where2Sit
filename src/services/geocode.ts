// Place search. Photon (OpenStreetMap data, built for search-as-you-type, forgives typos) answers
// suggestions and searches. Nominatim is only a fallback for an explicit search when Photon is
// down or finds nothing: its usage policy rules out autocomplete and allows ~1 request/s.
import {
  GEOCODE_BIAS_ROUND_DECIMALS,
  GEOCODE_DEBOUNCE_MS,
  GEOCODE_DETAIL_MAX_PARTS,
  GEOCODE_MIN_QUERY_LENGTH,
  GEOCODE_RESULT_LIMIT,
  HTTP_CACHE_MAX_ENTRIES,
  NOMINATIM_MIN_INTERVAL_MS,
} from '../config';
import type { LatLon } from '../core/types';
import { BASE_URLS, HttpError, fetchJson } from './http';

export type GeocodeResult = LatLon & {
  /** The whole label, as put in the input box once picked. */
  displayName: string;
  /** Headline and secondary line for the suggestion list. Absent for places built from coordinates. */
  name?: string;
  detail?: string;
};

export type SearchOptions = {
  /** Rank places near here higher, like a maps app does with the current view. */
  bias?: LatLon;
  /** Also try Nominatim if Photon fails or finds nothing. For explicit searches, never for typing. */
  fallback?: boolean;
};

// Keyed by normalised query and rounded bias, so "Zaragoza " and "zaragoza" share an entry.
const cache = new Map<string, Promise<GeocodeResult[]>>();
let nextNominatimSlotAt = 0;

export function clearGeocodeCache(): void {
  cache.clear();
  nextNominatimSlotAt = 0;
}

export function photonUrl(query: string, bias?: LatLon): string {
  const params = new URLSearchParams({ q: query, limit: String(GEOCODE_RESULT_LIMIT) });
  if (bias) {
    const [lat, lon] = roundedBias(bias);
    params.set('lat', lat);
    params.set('lon', lon);
  }
  return `${BASE_URLS.photon}/api/?${params}`;
}

export function nominatimUrl(query: string): string {
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: String(GEOCODE_RESULT_LIMIT),
    q: query,
  });
  return `${BASE_URLS.nominatim}/search?${params}`;
}

/** Search for a place. An empty list means nothing was found. */
export function geocode(query: string, options: SearchOptions = {}): Promise<GeocodeResult[]> {
  const text = normalize(query);
  if (!text) return Promise.resolve([]);
  const key = cacheKey(text, options.bias);

  const hit = cache.get(key);
  if (hit) return hit;

  const request = search(text, options);
  cache.set(key, request);
  while (cache.size > HTTP_CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  request.catch(() => {
    if (cache.get(key) === request) cache.delete(key);
  });
  return request;
}

async function search(query: string, { bias, fallback = false }: SearchOptions) {
  let found: GeocodeResult[] = [];
  try {
    found = parsePhoton(await fetchJson<unknown>(photonUrl(query, bias), { cache: false }));
  } catch (err) {
    if (!fallback || !(err instanceof HttpError)) throw err;
  }
  return found.length > 0 || !fallback ? found : searchNominatim(query);
}

/** Whether text is long enough to search for. Shorter text just clears the suggestions. */
export function isSearchable(text: string): boolean {
  return [...text.trim()].length >= GEOCODE_MIN_QUERY_LENGTH;
}

export type Suggester = {
  /** Call on every keystroke; requests only go out after a pause, for long enough queries. */
  input(text: string): void;
  /** Drops any pending request and ignores results still in flight. */
  cancel(): void;
};

export type SuggesterOptions = {
  /** True from the moment a search is queued until its results (or error) arrive. */
  onBusy?: (busy: boolean) => void;
  /** Where to rank results near, asked for at the time of each search. */
  getBias?: () => LatLon | undefined;
};

/**
 * Debounced autocomplete. Only the latest input's results are delivered; queries shorter than
 * GEOCODE_MIN_QUERY_LENGTH report an empty list straight away without a request.
 */
export function createSuggester(
  onResults: (query: string, results: GeocodeResult[]) => void,
  onError: (err: unknown) => void = () => {},
  { onBusy = () => {}, getBias = () => undefined }: SuggesterOptions = {},
): Suggester {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;

  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    generation++;
    onBusy(false);
  };

  return {
    input(text) {
      cancel();
      const query = text.trim();
      if (!isSearchable(query)) {
        onResults(query, []);
        return;
      }
      const mine = generation;
      const finish = (deliver: () => void) => {
        if (mine !== generation) return;
        onBusy(false);
        deliver();
      };
      onBusy(true);
      timer = setTimeout(() => {
        geocode(query, { bias: getBias() }).then(
          (results) => finish(() => onResults(query, results)),
          (err) => finish(() => onError(err)),
        );
      }, GEOCODE_DEBOUNCE_MS);
    },
    cancel,
  };
}

function normalize(query: string): string {
  return query.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Rounded (~11 km): plenty to rank nearby places, and not a precise position to send out. */
function roundedBias(bias: LatLon): [string, string] {
  return [
    bias.lat.toFixed(GEOCODE_BIAS_ROUND_DECIMALS),
    bias.lon.toFixed(GEOCODE_BIAS_ROUND_DECIMALS),
  ];
}

function cacheKey(text: string, bias?: LatLon): string {
  return bias ? `${text}@${roundedBias(bias)}` : text;
}

type PhotonProperties = {
  name?: string;
  street?: string;
  housenumber?: string;
  district?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
};

function parsePhoton(raw: unknown): GeocodeResult[] {
  const features = (raw as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) {
    throw new HttpError('invalid-json', 'Unexpected place search response');
  }
  const places = features.flatMap(
    (f: { geometry?: { coordinates?: unknown[] }; properties?: PhotonProperties }) => {
      const [lon, lat] = (f?.geometry?.coordinates ?? []).map(Number);
      const label = f?.properties && describePlace(f.properties);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !label) return [];
      return [{ lat: lat!, lon: lon!, ...label }];
    },
  );
  // A city, its municipality and its province often carry the same label: show it once.
  return places.filter((p, i) => places.findIndex((q) => q.displayName === p.displayName) === i);
}

/** "Name" plus a secondary line like "Aragón, España", leaving out anything that repeats the name. */
function describePlace(
  p: PhotonProperties,
): { displayName: string; name: string; detail: string } | null {
  const street = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : undefined;
  const name = p.name ?? street;
  if (!name) return null;

  const parts = [
    p.name && !name.includes(p.street ?? '\0') ? street : undefined,
    p.district,
    p.city ?? p.county,
    p.state,
    p.country,
  ];
  const detail = [...new Set(parts.filter((part): part is string => !!part && part !== name))]
    .slice(0, GEOCODE_DETAIL_MAX_PARTS)
    .join(', ');
  return { name, detail, displayName: detail ? `${name}, ${detail}` : name };
}

/** Spaces Nominatim request starts at least NOMINATIM_MIN_INTERVAL_MS apart, queueing if needed. */
async function waitForNominatimSlot(): Promise<void> {
  const now = Date.now();
  const startAt = Math.max(now, nextNominatimSlotAt);
  nextNominatimSlotAt = startAt + NOMINATIM_MIN_INTERVAL_MS;
  if (startAt > now) await new Promise((resolve) => setTimeout(resolve, startAt - now));
}

async function searchNominatim(query: string): Promise<GeocodeResult[]> {
  await waitForNominatimSlot();
  const url = nominatimUrl(query);
  const raw = await fetchJson<unknown>(url, { cache: false });
  if (!Array.isArray(raw)) {
    throw new HttpError('invalid-json', `Unexpected geocoder response: ${url}`);
  }
  return raw.flatMap((place: { lat?: unknown; lon?: unknown; display_name?: unknown }) => {
    const lat = Number(place.lat);
    const lon = Number(place.lon);
    const displayName = place.display_name;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || typeof displayName !== 'string') {
      return [];
    }
    return [{ lat, lon, displayName }];
  });
}
