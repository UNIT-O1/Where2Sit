// Colourful Leaflet map with route and sit-here segments. Whitepaper 5.2, 6.4.
// With a selection, hovering a block previews it and clicking pins it (shared with the timeline);
// the selected block gets a highlight plus heading and sun direction lines.
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MAP_HIGHLIGHT_WEIGHT_PX,
  MAP_HIT_WEIGHT_PX,
  MAP_SIT_RIGHT_DASH,
  MAP_SUN_VECTOR_LENGTH_PX,
  MAP_WORLD_CENTER,
  MAP_WORLD_ZOOM,
  USER_LOCATION_ZOOM,
} from '../config';
import { toRad } from '../core/geo';
import type { BlockSun } from '../core/sunvector';
import type { Block, LatLon } from '../core/types';
import type { BlockSelection } from './sync';

export type MapOptions = {
  selection?: BlockSelection;
  /** suns[i] belongs to blocks[i]. */
  suns?: (BlockSun | null)[];
  /** Roughly where the user is: the view when there is no route yet (no dot; the fix can be far off). */
  here?: LatLon | null;
};

// One live Leaflet map per container; Leaflet throws if L.map() is called twice on the same element.
const liveMaps = new WeakMap<HTMLElement, L.Map>();

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function toLatLngs(points: LatLon[]): L.LatLngExpression[] {
  return points.map((p) => [p.lat, p.lon]);
}

/** points is the full route (drawn once in ink); blocks overlay the stretches where a side matters. */
export function renderMap(
  container: HTMLElement,
  points: LatLon[],
  blocks: Block[],
  options: MapOptions = {},
): L.Map | null {
  liveMaps.get(container)?.remove();
  container.replaceChildren();

  const { selection, suns = [], here } = options;
  const ink = cssVar('--ink') || '#203a32';
  const accent = cssVar('--accent') || '#ffd447';
  const routeBase = cssVar('--route-base') || '#000000';
  const routeLeft = cssVar('--map-route-left') || '#ff7a3d';
  const routeRight = cssVar('--map-route-right') || '#027ad4';

  const map = L.map(container, { attributionControl: true, zoomControl: true });
  liveMaps.set(container, map);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    className: 'map-tiles-colorful',
  }).addTo(map);

  if (points.length === 0) {
    if (here) map.setView([here.lat, here.lon], USER_LOCATION_ZOOM);
    else map.setView(MAP_WORLD_CENTER, MAP_WORLD_ZOOM);
    return map;
  }

  // Base route: dark outline for contrast + black main line where no side preference is active
  L.polyline(toLatLngs(points), { color: routeBase, weight: 6, opacity: 0.3 }).addTo(map);
  L.polyline(toLatLngs(points), { color: routeBase, weight: 4, opacity: 1 }).addTo(map);

  // Overlay recommendations (sunSide right -> Sit Left/orange; sunSide left -> Sit Right/blue).
  for (const b of blocks) {
    if (b.sunSide === 'right') {
      L.polyline(toLatLngs(b.points), { color: routeLeft, weight: 5, opacity: 1 }).addTo(map);
    } else if (b.sunSide === 'left') {
      L.polyline(toLatLngs(b.points), {
        color: routeRight,
        weight: 5,
        opacity: 1,
        dashArray: MAP_SIT_RIGHT_DASH,
      }).addTo(map);
    }
  }

  const legend = new L.Control({ position: 'bottomleft' });
  legend.onAdd = () => {
    const element = L.DomUtil.create('div', 'map-legend');
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', 'Route colors');

    const legendItems = [
      ['route', 'No side preference'],
      ['left', 'Sit left'],
      ['right', 'Sit right'],
    ] as const;
    for (const [variant, label] of legendItems) {
      const item = L.DomUtil.create('div', 'map-legend-item', element);
      const swatch = L.DomUtil.create(
        'span',
        `map-legend-swatch map-legend-swatch-${variant}`,
        item,
      );
      swatch.setAttribute('aria-hidden', 'true');
      const text = L.DomUtil.create('span', 'map-legend-label', item);
      text.textContent = label;
    }
    return element;
  };
  legend.addTo(map);

  const startMarkerStyle = {
    radius: 6.5,
    color: '#0f5132',
    weight: 2,
    fillColor: '#198754',
    fillOpacity: 1,
  };
  const endMarkerStyle = {
    radius: 6.5,
    color: '#842029',
    weight: 2,
    fillColor: '#dc3545',
    fillOpacity: 1,
  };
  L.circleMarker(toLatLngs([points[0]!])[0]!, startMarkerStyle).addTo(map);
  L.circleMarker(toLatLngs([points.at(-1)!])[0]!, endMarkerStyle).addTo(map);

  if (selection) {
    // Invisible, wide lines over every block: something easy to hover or tap.
    blocks.forEach((b, i) => {
      if (b.points.length < 2) return;
      L.polyline(toLatLngs(b.points), { color: ink, weight: MAP_HIT_WEIGHT_PX, opacity: 0 })
        .on('mouseover', () => selection.preview(i))
        .on('mouseout', () => selection.preview(null))
        .on('click', () => selection.toggle(i))
        .addTo(map);
    });
  }

  map.fitBounds(L.polyline(toLatLngs(points)).getBounds(), { padding: [16, 16] });

  if (selection) {
    const overlay = L.layerGroup().addTo(map);

    const draw = () => {
      overlay.clearLayers();
      const i = selection.active();
      const block = i === null ? undefined : blocks[i];
      if (i === null || !block || block.points.length < 2) return;

      L.polyline(toLatLngs(block.points), {
        color: ink,
        weight: MAP_HIGHLIGHT_WEIGHT_PX,
        opacity: 0.3,
        interactive: false,
      }).addTo(overlay);

      const sun = suns[i];
      if (!sun) return;
      const origin = map.latLngToLayerPoint([sun.at.lat, sun.at.lon]);
      // Lines have a fixed length on screen, so they are redrawn when the zoom changes.
      const endAt = (bearingDeg: number) =>
        map.layerPointToLatLng(
          L.point(
            origin.x + MAP_SUN_VECTOR_LENGTH_PX * Math.sin(toRad(bearingDeg)),
            origin.y - MAP_SUN_VECTOR_LENGTH_PX * Math.cos(toRad(bearingDeg)),
          ),
        );
      const start = L.latLng(sun.at.lat, sun.at.lon);

      // Heading: solid ink. Sun (only while it is up): dashed accent. The angle between them is
      // what matters, and the dash pattern tells them apart without colour.
      L.polyline([start, endAt(sun.heading)], { color: ink, weight: 2, interactive: false }).addTo(
        overlay,
      );
      if (sun.elevation > 0) {
        L.polyline([start, endAt(sun.azimuth)], {
          color: accent,
          weight: 3,
          dashArray: '4 4',
          interactive: false,
        }).addTo(overlay);
      }
    };

    selection.subscribe(draw);
    map.on('zoomend', draw);
    draw();
  }

  return map;
}
