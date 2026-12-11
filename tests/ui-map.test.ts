// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';

const leaflet = vi.hoisted(() => {
  const mapInstance = {
    remove: vi.fn(),
    setView: vi.fn(),
    fitBounds: vi.fn(),
  };
  const polylineLayer = {
    addTo: vi.fn(),
    on: vi.fn(),
    getBounds: vi.fn(),
  };
  const markerLayer = { addTo: vi.fn() };
  const controlInstance = { onAdd: vi.fn(), addTo: vi.fn() };

  return {
    mapInstance,
    controlInstance,
    map: vi.fn(() => mapInstance),
    tileLayer: vi.fn(() => markerLayer),
    polyline: vi.fn((_points: unknown, _options?: { color?: string }) => polylineLayer),
    circleMarker: vi.fn(() => markerLayer),
    Control: vi.fn(function () {
      return controlInstance;
    }),
    DomUtil: {
      create: vi.fn((tag: string, className: string, parent?: HTMLElement) => {
        const element = document.createElement(tag);
        element.className = className;
        parent?.append(element);
        return element;
      }),
    },
  };
});

vi.mock('leaflet', () => leaflet);

import { renderMap } from '../src/ui/map';
import type { Block } from '../src/core/types';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('renderMap', () => {
  test('opens at country scale around the user when their location is known', () => {
    renderMap(document.createElement('div'), [], [], { here: { lat: 41.65, lon: -0.88 } });
    expect(leaflet.mapInstance.setView).toHaveBeenCalledWith([41.65, -0.88], 5);
    expect(leaflet.circleMarker).not.toHaveBeenCalled();
  });

  test('shows the whole world only when the location is unknown', () => {
    renderMap(document.createElement('div'), [], [], { here: null });
    expect(leaflet.mapInstance.setView).toHaveBeenCalledWith([20, 0], 2);
    expect(leaflet.circleMarker).not.toHaveBeenCalled();
  });

  // Regression: main.ts draws an empty map at startup and a second one for the result in the same
  // container. Leaflet throws "Map container is already initialized" unless the first is removed.
  // (Empty routes only: jsdom has no SVG renderer, so polylines can't be drawn here.)
  test('can render twice into the same container', () => {
    const host = document.createElement('div');
    document.body.append(host);
    expect(() => {
      renderMap(host, [], []);
      renderMap(host, [], []);
    }).not.toThrow();
  });

  test('uses black for the base route and recommendation colors for side-specific blocks', () => {
    const host = document.createElement('div');
    const points = [
      { lat: 51.5, lon: -0.1 },
      { lat: 51.6, lon: -0.2 },
    ];
    const blocks: Block[] = [
      { sunSide: 'right', durationSec: 60, startSec: 0, points, strong: false },
      { sunSide: 'left', durationSec: 60, startSec: 60, points, strong: false },
    ];

    renderMap(host, points, blocks);

    const routeColors = leaflet.polyline.mock.calls
      .slice(0, 4)
      .map(([, options]) => options?.color);
    expect(routeColors).toEqual(['#000000', '#000000', '#ff7a3d', '#027ad4']);
  });

  test('labels route colors in the map legend', () => {
    const host = document.createElement('div');
    const points = [
      { lat: 51.5, lon: -0.1 },
      { lat: 51.6, lon: -0.2 },
    ];

    renderMap(host, points, []);

    const legend = leaflet.controlInstance.onAdd() as HTMLElement;
    expect(legend.getAttribute('aria-label')).toBe('Route colors');
    expect(legend.textContent).toBe('No side preferenceSit leftSit right');
  });
});
