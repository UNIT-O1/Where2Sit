// Where the sun is, relative to the vehicle, for one block. Feeds the map's sun vector and the
// readout under the timeline. Whitepaper 4.4, 4.5 (same sign convention: positive = sun on the right).
import { MIN_BEARING_MOVEMENT_M, SUN_VECTOR_HEADING_WINDOW } from '../config';
import { bearing, haversine, normalizeAngle } from './geo';
import { sunPosition } from './sun';
import type { Block, LatLon } from './types';

export type BlockSun = {
  /** Middle of the block, where the vector is drawn. */
  at: LatLon;
  /** Vehicle heading there, degrees, 0 = north. */
  heading: number;
  /** Sun azimuth (0 = north, clockwise) and elevation, degrees. */
  azimuth: number;
  elevation: number;
  /** azimuth - heading in (-180, 180]. Positive = sun to the right of the direction of travel. */
  relative: number;
};

/** departureUtc is the trip's start instant; block times are seconds relative to it. */
export function sunForBlock(block: Block, departureUtc: Date): BlockSun | null {
  const pts = block.points;
  if (pts.length < 2) return null;

  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + haversine(pts[i - 1]!, pts[i]!));
  const total = cum[cum.length - 1]!;
  if (total === 0) return null;

  const pointAt = (dist: number): LatLon => {
    for (let i = 1; i < pts.length; i++) {
      if (cum[i]! >= dist) {
        const span = cum[i]! - cum[i - 1]!;
        const f = span > 0 ? (dist - cum[i - 1]!) / span : 0;
        const a = pts[i - 1]!;
        const b = pts[i]!;
        return { lat: a.lat + f * (b.lat - a.lat), lon: a.lon + f * (b.lon - a.lon) };
      }
    }
    return pts[pts.length - 1]!;
  };

  const at = pointAt(total / 2);
  const from = pointAt(total * SUN_VECTOR_HEADING_WINDOW[0]);
  const to = pointAt(total * SUN_VECTOR_HEADING_WINDOW[1]);
  const heading =
    haversine(from, to) > MIN_BEARING_MOVEMENT_M
      ? bearing(from, to)
      : bearing(pts[0]!, pts[pts.length - 1]!);

  const instant = new Date(
    departureUtc.getTime() + (block.startSec + block.durationSec / 2) * 1000,
  );
  const sun = sunPosition(at.lat, at.lon, instant);
  return {
    at,
    heading,
    azimuth: sun.azimuth,
    elevation: sun.elevation,
    relative: normalizeAngle(sun.azimuth - heading),
  };
}
