// All thresholds and magic numbers used by core/* live here (project rule).
// Section references are to docs/sunside-whitepaper.md.

/** Whitepaper 4.3 (A1): heading drift since segment start that forces a new segment. */
export const HEADING_DRIFT_MAX_DEG = 18;

/** Whitepaper 4.3 (A2): max distance since segment start before forcing a new segment. */
export const SEGMENT_MAX_DISTANCE_M = 20_000;

/** Whitepaper 4.3 (A3): max elapsed time since segment start before forcing a new segment. */
export const SEGMENT_MAX_TIME_SEC = 20 * 60;

/** Whitepaper 4.3: minimum movement before an initial segment bearing is trusted. */
export const MIN_BEARING_MOVEMENT_M = 10;

/** The A1-A3 caps as one object, so tests can vary them (whitepaper 9: stability at +/-25%). */
export const DEFAULT_SEGMENT_LIMITS = {
  headingDriftDeg: HEADING_DRIFT_MAX_DEG,
  maxDistanceM: SEGMENT_MAX_DISTANCE_M,
  maxTimeSec: SEGMENT_MAX_TIME_SEC,
};
export type SegmentLimits = typeof DEFAULT_SEGMENT_LIMITS;

/** Mean Earth radius (IUGG), metres. Used by haversine. */
export const EARTH_RADIUS_M = 6_371_008.8;

/** Whitepaper 4.5 (A4): relative angle range (degrees) where the sun counts as hitting a side window. */
export const SIDE_WINDOW_MIN_DEG = 40;
export const SIDE_WINDOW_MAX_DEG = 140;

/** Whitepaper 4.5 (A5): elevation above which the sun is considered blocked by the roof ("overhead"). */
export const OVERHEAD_CUTOFF_ELEVATION_DEG = 58;

/** Whitepaper 4.5 (A6): elevation below which side-window sun is flagged as "strong" glare. */
export const STRONG_GLARE_ELEVATION_DEG = 20;

/** Whitepaper 4.8 (A7): exposure ratio one side needs over the other for a confident verdict. */
export const DOMINANCE_RATIO = 1.3;

/** Whitepaper 4.7 (A8): blocks shorter than this are absorbed into the longer neighbour. */
export const MIN_BLOCK_DURATION_SEC = 5 * 60;

/** Whitepaper 4.8 (v1.1, driver mode): elevation below which a sun-ahead condition is flagged for drivers. */
export const DRIVER_LOW_SUN_ELEVATION_DEG = 20;

/** Place search as you type (Photon): wait this long after the last keystroke, and for at least this many characters. */
export const GEOCODE_DEBOUNCE_MS = 120;
export const GEOCODE_MIN_QUERY_LENGTH = 3;

/** Place search: how many parts (district, city, state, country...) the secondary line of a suggestion may show. */
export const GEOCODE_DETAIL_MAX_PARTS = 3;

/** Place search: nearby-ranking coordinates are rounded to this many decimals (~11 km) when caching results. */
export const GEOCODE_BIAS_ROUND_DECIMALS = 1;

/** Nominatim (fallback search only) allows roughly 1 request per second; requests are spaced this far apart. */
export const NOMINATIM_MIN_INTERVAL_MS = 1000;

/** Number of place candidates requested per geocode search. */
export const GEOCODE_RESULT_LIMIT = 5;

/** Whitepaper 5.5: network call timeout and retry budget for services/*. */
export const HTTP_TIMEOUT_MS = 8000;
export const HTTP_MAX_RETRIES = 1;

/** Wait before the retry, doubled per further attempt. At least 1 s so a retry to Nominatim stays within its limit. */
export const HTTP_RETRY_BACKOFF_MS = 1000;

/** In-memory response cache size (entries, oldest evicted first). Trips only ever need a handful. */
export const HTTP_CACHE_MAX_ENTRIES = 100;

/** Departure presets (UX, not in whitepaper): the "+30m" chip adds this many minutes to now. */
export const DEPARTURE_PRESET_SOON_MIN = 30;

/** Departure presets: the "Tomorrow" chip sets this local hour (24h clock, must be 1-11: the label says AM). */
export const DEPARTURE_PRESET_TOMORROW_HOUR = 8;

/** Whitepaper 5.7: decimal places kept for coordinates in the share link (5 is about 1 m). */
export const SHARE_COORD_DECIMALS = 5;

/** How long the "Link copied to clipboard" feedback stays on screen. */
export const SHARE_FEEDBACK_MS = 2500;

/** Number of status steps shown while a trip is being worked out (geocode, route, sun). */
export const LOADING_STEP_COUNT = 3;

/**
 * Sun vector: the vehicle heading for a block is the bearing between these two points, given as
 * fractions of the block's length. A window around the middle keeps it local on curved blocks.
 */
export const SUN_VECTOR_HEADING_WINDOW = [0.4, 0.6] as const;

/** Map: length of the heading / sun direction lines drawn on a selected block, in screen pixels. */
export const MAP_SUN_VECTOR_LENGTH_PX = 56;

/** Map: stroke width of the invisible hit area over each block, so thin routes are easy to hover. */
export const MAP_HIT_WEIGHT_PX = 16;

/** Map: stroke width of the highlight drawn under the selected block. */
export const MAP_HIGHLIGHT_WEIGHT_PX = 9;

/** Theme: localStorage key for the user's light/dark choice. The inline script in index.html reads the same key. */
export const THEME_STORAGE_KEY = 'where2sit-theme';

/** Theme: browser chrome colour per theme. Must match --page-bg in styles.css. */
export const THEME_CHROME_COLORS = { light: '#f3f0e8', dark: '#151a17' } as const;

/** Map: dash pattern for "sit right" route stretches, so left and right differ without colour. */
export const MAP_SIT_RIGHT_DASH = '10 6';

/** Bottom sheet: result height is this share of the viewport height, clamped to the min and max (px). */
export const SHEET_RESULT_VIEWPORT_SHARE = 0.76;
export const SHEET_RESULT_MIN_PX = 440;
export const SHEET_RESULT_MAX_PX = 620;

/** Bottom sheet: collapsed height is this share of the viewport height, clamped to the min and max (px). */
export const SHEET_COMPACT_VIEWPORT_SHARE = 0.12;
export const SHEET_COMPACT_MIN_PX = 70;
export const SHEET_COMPACT_MAX_PX = 90;

/** Bottom sheet: smallest height the drag can reach, and the gap kept below the top of the screen (px). */
export const SHEET_DRAG_MIN_PX = 80;
export const SHEET_TOP_GAP_PX = 24;

/** Map: breathing room between the route and the screen edge or the sheet when fitting the route (px). */
export const MAP_FIT_PADDING_PX = 24;

/** Map: Leaflet's built-in gap around its corner controls (px), counted when keeping the route clear of the legend. */
export const MAP_CONTROL_MARGIN_PX = 10;

/** Map: zoom when opening on the user's location. Country scale on purpose: a laptop's IP/Wi-Fi fix can be hundreds of km off. */
export const USER_LOCATION_ZOOM = 5;
export const MAP_WORLD_CENTER: [number, number] = [20, 0];
export const MAP_WORLD_ZOOM = 2;

/** Locating the user: give up after this long (ms), and accept a position up to this old (ms). */
export const LOCATE_TIMEOUT_MS = 10_000;
export const LOCATE_MAX_AGE_MS = 10 * 60_000;
