/**
 * Two money measures per day or month as lines, used by the dashboard and reports. The second line is dashed so the
 * first still shows when the two are equal. The browser only scales server values to pixels; every amount printed in
 * the readout is formatted, never computed.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatDay, formatMonth } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

/** Width used until the real width is measured (and where there is no ResizeObserver, such as tests). */
const DEFAULT_W = 720;
const H = 230;
const LEFT = 52;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 28;
const compact = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1 });

/** Rounds a step up to 1, 2, 5 or 10 times a power of ten so the axis ticks read cleanly. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const mantissa = value / power;
  return (mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 5 ? 5 : 10) * power;
}

/** One plotted period: its first day, its last day and the two server amounts. */
export interface ChartPoint {
  from?: string;
  to?: string;
  first: number;
  second: number;
}

export interface LineGapChartProps {
  points: ChartPoint[];
  rangeLabel: string;
  /** What the two measures are together, for the chart's accessible name. */
  title?: string;
  firstLabel?: string;
  secondLabel?: string;
  /** Key text for the shaded stretch where the first measure is above the second; omit to leave it unshaded. */
  gapLabel?: string;
  unit?: 'day' | 'month';
}

/** Two-line chart with an arrow-key and pointer readout; the table beneath it stays the exact source. */
export function LineGapChart({ points, rangeLabel, title = 'Sales and collections', firstLabel = 'Sales', secondLabel = 'Collected', gapLabel, unit = 'day' }: LineGapChartProps) {
  const dateLabel = unit === 'month' ? formatMonth : formatDay;
  const [active, setActive] = useState<number | null>(null);
  // Draw at the real pixel width so axis text stays readable on a phone instead of shrinking with the picture.
  const [W, setW] = useState(DEFAULT_W);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = box.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => entry && setW(Math.max(260, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const readoutId = useId();
  const count = points.length;
  // Net amounts can dip below zero when cancellations outweigh sales, so the axis spans the real minimum and maximum.
  const values = points.flatMap((p) => [p.first, p.second]);
  const step = niceMax((Math.max(0, ...values) - Math.min(0, ...values)) / 4);
  const low = Math.floor(Math.min(0, ...values) / step) * step;
  const high = Math.max(low + step, Math.ceil(Math.max(0, ...values) / step) * step);
  // A single day has no line to draw, so it sits in the middle.
  const x = (i: number) => (count === 1 ? (LEFT + W - RIGHT) / 2 : LEFT + (i * (W - LEFT - RIGHT)) / (count - 1));
  const y = (value: number) => TOP + (1 - (value - low) / (high - low)) * (H - TOP - BOTTOM);
  const sales = (p: ChartPoint) => p.first;
  const got = (p: ChartPoint) => p.second;
  const line = (read: (p: ChartPoint) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(read(p)).toFixed(1)}`).join(' ');
  // The shaded gap is bounded above by the first measure and below by the second, never above the first.
  const gap =
    line(sales) +
    ' ' +
    [...points.keys()].reverse().map((i) => `L${x(i).toFixed(1)} ${y(Math.min(got(points[i]!), sales(points[i]!))).toFixed(1)}`).join(' ') +
    ' Z';
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, n) => low + n * step);
  const first = points[0]?.from;
  const last = points.at(-1)?.to;
  const label =
    `${title} per ${unit}` +
    (first && last ? ' from ' + formatDay(first) + ' to ' + formatDay(last) : '') +
    (gapLabel ? `. The shaded area is ${gapLabel.toLowerCase()}` : '') +
    `. Use the left and right arrow keys to read each ${unit}; exact values are in the figures table.`;

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    const index = count === 1 ? 0 : Math.round(((px - LEFT) / (W - LEFT - RIGHT)) * (count - 1));
    setActive(Math.max(0, Math.min(count - 1, index)));
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') return setActive(null);
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setActive((current) => Math.max(0, Math.min(count - 1, (current ?? count - 1) + (event.key === 'ArrowLeft' ? -1 : 1))));
  };

  const shown = active === null ? undefined : points[active];
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Chart key">
        <li className="inline-flex items-center gap-2"><span aria-hidden className="h-1 w-4 rounded bg-brand" />{firstLabel}</li>
        <li className="inline-flex items-center gap-2"><span aria-hidden className="h-1 w-5 bg-[linear-gradient(90deg,var(--color-chart-collections)_40%,transparent_40%_60%,var(--color-chart-collections)_60%)]" />{secondLabel}</li>
        {gapLabel ? <li className="inline-flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-accent/40" />{gapLabel}</li> : null}
      </ul>
      {/* The chart is read with the arrow keys and pointer, so this group must take focus and handle events. */}
      {/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div
        ref={box}
        role="group"
        aria-label={label}
        aria-describedby={readoutId}
        tabIndex={0}
        className="relative rounded-[var(--radius-control)]"
        onPointerMove={move}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((current) => current ?? count - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={key}
        /* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
      >
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="block h-auto w-full overflow-visible">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={W - RIGHT} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--color-border-strong)' : 'var(--color-border)'} />
              <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted text-xs">
                {tick === 0 ? '0' : compact.format(tick)}
              </text>
            </g>
          ))}
          {first ? <text x={LEFT} y={H - 6} className="fill-muted text-xs">{dateLabel(first)}</text> : null}
          {last && count > 1 ? <text x={W - RIGHT} y={H - 6} textAnchor="end" className="fill-muted text-xs">{dateLabel(last)}</text> : null}
          {count > 1 ? (
            <>
              {gapLabel ? <path d={gap} fill="var(--color-accent)" fillOpacity="0.4" /> : null}
              <path d={line(sales)} pathLength={1} className="chart-draw" fill="none" stroke="var(--color-brand)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
              <path d={line(got)} strokeDasharray="8 8" fill="none" stroke="var(--color-chart-collections)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="butt" />
            </>
          ) : null}
          {points.map((p, i) => (i === count - 1 || count === 1 ? (
            <g key={p.from ?? i}>
              <circle cx={x(i)} cy={y(sales(p))} r="4.5" fill="var(--color-brand)" />
              <circle cx={x(i)} cy={y(got(p))} r="4.5" fill="var(--color-chart-collections)" />
            </g>
          ) : null))}
          {active !== null && shown ? <line x1={x(active)} x2={x(active)} y1={TOP} y2={H - BOTTOM} stroke="var(--color-text)" strokeDasharray="3 3" /> : null}
        </svg>
        <div id={readoutId} role="status" className="sr-only">
          {shown ? `${shown.from ? dateLabel(shown.from) : unit}: ${firstLabel.toLowerCase()} ${formatMoney(sales(shown))}, ${secondLabel.toLowerCase()} ${formatMoney(got(shown))}.` : rangeLabel}
        </div>
        {shown && active !== null ? (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 rounded-lg bg-text px-3 py-2 text-sm whitespace-nowrap text-white"
            style={{ left: `${(x(active) / W) * 100}%`, top: `${(y(Math.max(sales(shown), got(shown))) / H) * 100}%`, marginTop: '-8px', translate: `-${(x(active) / W) * 100}% -100%` }}
          >
            <b className="block font-semibold">{shown.from ? dateLabel(shown.from) : ''}</b>
            <span className="tabular">{firstLabel} {formatMoney(sales(shown))}</span>
            <br />
            <span className="tabular">{secondLabel} {formatMoney(got(shown))}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
