import { describe, expect, test } from 'vitest';
import { glareSeconds } from '../src/core/summary';
import { sunForBlock } from '../src/core/sunvector';
import { departurePreset, isLocalDateTime } from '../src/core/tz';
import type { Block, Segment, Verdict } from '../src/core/types';
import { destination } from './helpers';

const TOKYO = { lat: 35.68, lon: 139.69 };
const NEW_YORK = { lat: 40.71, lon: -74.0 };

describe('departurePreset (origin-local clock, A13)', () => {
  test('now, +30m and tomorrow are read in the origin zone', () => {
    const now = new Date('2026-06-21T20:30:00Z'); // 05:30 on the 22nd in Tokyo (UTC+9)
    expect(departurePreset('now', now, TOKYO)).toBe('2026-06-22T05:30');
    expect(departurePreset('soon', now, TOKYO)).toBe('2026-06-22T06:00');
    expect(departurePreset('tomorrow', now, TOKYO)).toBe('2026-06-23T08:00');
  });

  test('the same instant gives a different date in another zone', () => {
    const now = new Date('2026-06-21T02:00:00Z'); // 22:00 on the 20th in New York (EDT)
    expect(departurePreset('now', now, NEW_YORK)).toBe('2026-06-20T22:00');
    expect(departurePreset('tomorrow', now, NEW_YORK)).toBe('2026-06-21T08:00');
  });

  test('tomorrow rolls over month and year ends', () => {
    expect(departurePreset('tomorrow', new Date('2026-12-31T12:00:00Z'), TOKYO)).toBe(
      '2027-01-01T08:00',
    );
  });

  test('results are valid datetime-local values, with or without an origin', () => {
    const now = new Date('2026-03-01T09:05:00Z');
    for (const preset of ['now', 'soon', 'tomorrow'] as const) {
      expect(isLocalDateTime(departurePreset(preset, now))).toBe(true);
      expect(isLocalDateTime(departurePreset(preset, now, TOKYO))).toBe(true);
    }
  });
});

describe('glareSeconds', () => {
  const seg = (durationSec: number) => ({ durationSec }) as Segment;
  const verdict = (strong: boolean): Verdict => ({ sunSide: 'left', strong, reason: '' });

  test('sums only the segments flagged strong', () => {
    const segments = [seg(600), seg(300), seg(1200)];
    expect(glareSeconds(segments, [verdict(true), verdict(false), verdict(true)])).toBe(1800);
  });

  test('is zero when nothing is strong', () => {
    expect(glareSeconds([seg(600)], [verdict(false)])).toBe(0);
  });
});

describe('sunForBlock', () => {
  const start = { lat: 0, lon: 0 };
  // Heading north along the meridian, 10 km.
  const north: Block = {
    sunSide: 'right',
    durationSec: 600,
    startSec: 0,
    strong: false,
    points: [start, destination(start, 0, 5000), destination(start, 0, 10_000)],
  };

  test('reports the heading of the block', () => {
    const sun = sunForBlock(north, new Date('2026-03-20T06:00:00Z'))!;
    expect(sun.heading).toBeCloseTo(0, 0);
    expect(sun.at.lat).toBeGreaterThan(0);
  });

  test('morning sun in the east is on the right when heading north', () => {
    const sun = sunForBlock(north, new Date('2026-03-20T08:00:00Z'))!; // equinox, ~2h after sunrise
    expect(sun.elevation).toBeGreaterThan(0);
    expect(sun.relative).toBeGreaterThan(40);
    expect(sun.relative).toBeLessThan(140);
  });

  test('a block with no geometry has no sun vector', () => {
    expect(sunForBlock({ ...north, points: [] }, new Date())).toBeNull();
    expect(sunForBlock({ ...north, points: [start, start] }, new Date())).toBeNull();
  });
});
