// The result view: verdict, metrics, share actions, timeline and sun readout for one trip.
import type { SunMode } from '../core/summary';
import type { TripData } from '../trip';
import { renderEditAction } from './edit';
import { renderMetrics } from './metrics';
import { renderShareActions, shareUrl, syncHash, type ShareState } from './share';
import { renderSunReadout } from './sunvector';
import type { BlockSelection } from './sync';
import { renderTimeline } from './timeline';
import { renderVerdict } from './verdict';

export type ResultView = { setMode(mode: SunMode): void };

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function renderResult(
  container: HTMLElement,
  data: TripData,
  initialMode: SunMode,
  selection: BlockSelection,
  onEdit: () => void,
): ResultView {
  let mode = initialMode;
  const shareState = (): ShareState => ({
    from: data.from,
    to: data.to,
    departureLocal: data.departureLocal,
    mode,
  });

  const editEl = element('div');
  renderEditAction(editEl, onEdit);
  const verdictEl = element('div');
  const metricsEl = element('div');
  const actionsEl = element('div');
  const timelineEl = element('div', 'timeline');
  const readoutEl = element('p');

  container.replaceChildren(editEl);
  if (data.usedDeviceZone) {
    container.append(
      element(
        'p',
        'notice',
        "Couldn't find the time zone at the origin; using your device's time zone instead.",
      ),
    );
  }
  container.append(
    element(
      'p',
      'trip-line',
      `Departs ${data.departureLocal.replace('T', ' ')}, local time at the start.`,
    ),
    verdictEl,
    metricsEl,
    actionsEl,
    timelineEl,
    readoutEl,
    element(
      'p',
      'assumptions',
      'Assumes free-flowing traffic and a car. Weather, tinted glass, buildings and trees are not modelled.',
    ),
  );

  const renderModeDependent = () => {
    renderVerdict(verdictEl, data.summary, data.totalSec, mode);
    renderTimeline(timelineEl, data.blocks, mode, selection);
  };
  renderModeDependent();
  renderMetrics(metricsEl, {
    durationSec: data.totalSec,
    switches: data.summary.switches,
    glareSec: data.glareSec,
  });
  renderShareActions(actionsEl, () => shareUrl(shareState()));
  renderSunReadout(readoutEl, data.blocks, data.suns, selection);
  syncHash(shareState());

  return {
    setMode(next) {
      mode = next;
      renderModeDependent();
      syncHash(shareState());
    },
  };
}
