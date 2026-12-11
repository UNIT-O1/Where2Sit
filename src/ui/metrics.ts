// Trip metrics under the verdict: a hairline grid of three plain-text stats. No icons (whitepaper 6.2).
import { formatDuration } from './format';

export type TripMetrics = {
  durationSec: number;
  switches: number;
  glareSec: number;
};

export function renderMetrics(container: HTMLElement, metrics: TripMetrics): void {
  container.replaceChildren();
  container.className = 'metrics';

  const switches =
    metrics.switches === 0
      ? 'None'
      : `${metrics.switches} ${metrics.switches === 1 ? 'switch' : 'switches'}`;
  const glare = metrics.glareSec > 0 ? `${formatDuration(metrics.glareSec)} low sun` : 'None';

  const list = document.createElement('dl');
  for (const [label, value] of [
    ['Duration', formatDuration(metrics.durationSec)],
    ['Side switches', switches],
    ['Glare warning', glare],
  ] as const) {
    const item = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    item.append(dt, dd);
    list.append(item);
  }
  container.append(list);
}
