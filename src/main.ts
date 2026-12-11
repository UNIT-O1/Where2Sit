// Wires the page together: form -> trip pipeline -> result, map and sheet.
import * as L from 'leaflet';
import './styles.css';
import { LOADING_STEP_COUNT, MAP_CONTROL_MARGIN_PX } from './config';
import { seatForMode, type SunMode } from './core/summary';
import type { LatLon } from './core/types';
import { planTrip, type TripData, type TripInput } from './trip';
import { describeFailure } from './ui/failure';
import { initForm } from './ui/form';
import { formatCompactSummary, formatStep } from './ui/format';
import { buildLayout, setLoadingStatus } from './ui/layout';
import { renderMap } from './ui/map';
import { renderResult, type ResultView } from './ui/result';
import { decodeTripFromHash } from './ui/share';
import { createSheet } from './ui/sheet';
import { locateUser } from './ui/location';
import { renderState } from './ui/state';
import { createBlockSelection, type BlockSelection } from './ui/sync';
import { createThemeToggle, initTheme, subscribeTheme } from './ui/theme';

/** Lets the browser paint the status line before a stretch of synchronous work. */
function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

/** Label for a place that only exists as coordinates (opened from a shared link). */
function coordinateLabel(p: LatLon): string {
  return `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;
}

/** What is on screen, so switching Avoid/Seek can re-render it without a new route. */
type Shown = { data: TripData; selection: BlockSelection; mode: SunMode; view: ResultView };

function main() {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('#app not found');

  initTheme();
  const { mapHost, status, parts } = buildLayout(app);
  app.append(createThemeToggle());

  // Error messages sit above the form, which stays visible so the user can edit and retry.
  const stateEl = document.createElement('div');
  parts.formContainer.prepend(stateEl);

  let shown: Shown | null = null;
  let map: L.Map | null = null;
  let userLocation: LatLon | null = null;

  // The map reads its colours when drawn, so it is redrawn after a theme change too.
  const drawMap = () => {
    map = shown
      ? renderMap(mapHost, shown.data.points, shown.data.blocks, {
          suns: shown.data.suns,
          selection: shown.selection,
          here: userLocation,
        })
      : renderMap(mapHost, [], [], { here: userLocation });
  };

  const sheet = createSheet(parts, {
    hasResult: () => shown !== null,
    summaryText: () =>
      shown
        ? formatCompactSummary(
            seatForMode(shown.data.summary.avoidSide, shown.mode),
            shown.data.totalSec,
          )
        : '',
    fitRoute(paddingTopLeft, paddingBottomRight) {
      if (!map || !shown) return;
      // The legend sits at the map's bottom edge, so keep the route clear of it.
      const legend = mapHost.querySelector<HTMLElement>('.map-legend');
      const legendHeight = legend ? legend.offsetHeight + MAP_CONTROL_MARGIN_PX : 0;
      map.fitBounds(L.latLngBounds(shown.data.points.map((p) => [p.lat, p.lon])), {
        paddingTopLeft,
        paddingBottomRight: [paddingBottomRight[0], paddingBottomRight[1] + legendHeight],
        animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        maxZoom: 16,
      });
    },
  });

  sheet.setState('input');
  drawMap();
  subscribeTheme(() => {
    drawMap();
    sheet.setState(sheet.state());
  });

  const editTrip = () => {
    sheet.setState('input');
    parts.formContainer.querySelector('input')?.focus();
  };

  const run = async (input: TripInput) => {
    renderState(stateEl, null);
    parts.result.hidden = true;
    parts.result.classList.remove('fade-in');
    form.setBusy(true);

    try {
      const data = await planTrip(input, async (step, label) => {
        setLoadingStatus(status, formatStep(step, LOADING_STEP_COUNT, label));
        if (step === LOADING_STEP_COUNT) await nextPaint();
      });
      const selection = createBlockSelection();
      setLoadingStatus(status, null);
      const view = renderResult(parts.result, data, input.mode, selection, editTrip);
      shown = { data, selection, mode: input.mode, view };
      parts.result.classList.add('fade-in');
      drawMap();
      sheet.setState('result');
    } catch (err) {
      const failure = describeFailure(err, input);
      setLoadingStatus(status, null);
      renderState(stateEl, {
        kind: failure.kind,
        text: failure.text,
        onRetry: failure.retryable ? () => void run(input) : undefined,
      });
    } finally {
      form.setBusy(false);
    }
  };

  const form = initForm(
    parts.formContainer,
    run,
    (mode) => {
      if (!shown) return;
      shown.mode = mode;
      sheet.updateSummary();
      shown.view.setMode(mode);
    },
    { getUserLocation: () => userLocation },
  );

  // Ask where the user is and open the map there. A trip already on screen is left alone.
  void locateUser().then((here) => {
    userLocation = here;
    if (here && !shown) drawMap();
  });

  const shared = decodeTripFromHash(location.hash);
  if (shared) {
    const fromPlace = { ...shared.from, displayName: coordinateLabel(shared.from) };
    const toPlace = { ...shared.to, displayName: coordinateLabel(shared.to) };
    const input: TripInput = {
      from: fromPlace.displayName,
      to: toPlace.displayName,
      fromPlace,
      toPlace,
      departureLocal: shared.departureLocal,
      mode: shared.mode,
    };
    form.setValues(input);
    void run(input);
  }
}

main();
