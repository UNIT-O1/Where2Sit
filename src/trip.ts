// The trip pipeline: places -> driving route -> timed points -> segments -> sun verdicts -> blocks.
// UI-free, so the whole flow can be tested with only the network mocked.
import { absorbShortBlocks, mergeBlocks } from './core/merge';
import { segmentRoute } from './core/segment';
import { glareSeconds, summarize, type SunMode } from './core/summary';
import { sunForBlock, type BlockSun } from './core/sunvector';
import { flattenAndTime } from './core/timeline';
import type { Block, LatLon, Summary } from './core/types';
import { originLocalToUtc } from './core/tz';
import { verdictFor } from './core/verdict';
import { geocode, type GeocodeResult } from './services/geocode';
import { getRoute } from './services/route';

export type TripInput = {
  from: string;
  to: string;
  fromPlace: GeocodeResult | undefined;
  toPlace: GeocodeResult | undefined;
  departureLocal: string;
  mode: SunMode;
};

export type TripData = {
  from: GeocodeResult;
  to: GeocodeResult;
  departureLocal: string;
  points: LatLon[];
  blocks: Block[];
  summary: Summary;
  totalSec: number;
  glareSec: number;
  suns: (BlockSun | null)[];
  usedDeviceZone: boolean;
};

export class PlaceNotFoundError extends Error {
  constructor(readonly place: string) {
    super(`Couldn't find "${place}"`);
  }
}

async function resolvePlace(
  name: string,
  picked: GeocodeResult | undefined,
  bias?: LatLon,
): Promise<GeocodeResult> {
  if (picked) return picked;
  const first = (await geocode(name, { bias, fallback: true }))[0];
  if (!first) throw new PlaceNotFoundError(name);
  return first;
}

/**
 * onProgress(step, label) fires before each of the three stages and may be async: the pipeline
 * waits for it, which lets the caller paint a status line before the CPU-heavy last stage.
 */
export async function planTrip(
  input: TripInput,
  onProgress: (step: number, label: string) => void | Promise<void> = () => {},
): Promise<TripData> {
  await onProgress(1, 'Geocoding places');
  // One after the other: if the first place isn't found, the second search is never sent.
  const from = await resolvePlace(input.from, input.fromPlace);
  const to = await resolvePlace(input.to, input.toPlace, from);

  await onProgress(2, 'Calculating route');
  const departure = originLocalToUtc(from, input.departureLocal);
  const steps = await getRoute(from, to);

  await onProgress(3, 'Computing solar azimuth');
  const points = flattenAndTime(steps);
  const segments = segmentRoute(points);
  const verdicts = segments.map((s) => verdictFor(s, departure.utc));
  const blocks = absorbShortBlocks(mergeBlocks(segments, verdicts));

  return {
    from,
    to,
    departureLocal: input.departureLocal,
    points,
    blocks,
    summary: summarize(blocks),
    totalSec: blocks.reduce((sum, b) => sum + b.durationSec, 0),
    glareSec: glareSeconds(segments, verdicts),
    suns: blocks.map((b) => sunForBlock(b, departure.utc)),
    usedDeviceZone: departure.usedDeviceZone,
  };
}
