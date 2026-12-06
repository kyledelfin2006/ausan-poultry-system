/** A donut of counts with a legend that carries the words and numbers, so colour is never the only signal. */
import { Link } from 'react-router';

export interface DonutSlice {
  label: string;
  value: number;
  /** A CSS colour value. */
  color: string;
  /** Where the legend row links to. */
  to?: string;
}

/** Slices are drawn from server counts; the browser only converts them to arc lengths. */
export function Donut({ slices, total, centreLabel }: { slices: DonutSlice[]; total: number; centreLabel: string }) {
  let offset = 0;
  const summary = slices.map((slice) => `${slice.value} ${slice.label.toLowerCase()}`).join(', ');
  return (
    <div className="flex items-center gap-5">
      <div role="img" aria-label={`${total} ${centreLabel}: ${summary}`} className="relative size-32 shrink-0">
        <svg viewBox="0 0 36 36" aria-hidden className="size-full -rotate-90">
          <circle cx="18" cy="18" r="15.9155" fill="none" stroke="var(--color-border)" strokeWidth="4" />
          {total > 0
            ? slices.map((slice) => {
                const length = (slice.value / total) * 100;
                // A hair of gap between slices so neighbouring colours stay distinct.
                const drawn = slice.value > 0 ? Math.max(0, length - (slices.filter((s) => s.value > 0).length > 1 ? 1 : 0)) : 0;
                const start = offset;
                offset += length;
                return drawn > 0 ? (
                  <circle key={slice.label} cx="18" cy="18" r="15.9155" fill="none" stroke={slice.color} strokeWidth="4" strokeDasharray={`${drawn} ${100 - drawn}`} strokeDashoffset={-start} />
                ) : null;
              })
            : null}
        </svg>
        <div aria-hidden className="absolute inset-0 grid place-content-center text-center">
          <b className="font-heading text-2xl leading-none tabular">{total}</b>
          <span className="text-xs text-muted">{centreLabel}</span>
        </div>
      </div>
      <ul className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
        {slices.map((slice) => {
          const row = (
            <>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: slice.color }} />
                {slice.label}
              </span>
              <b className="tabular">{slice.value}</b>
            </>
          );
          return (
            <li key={slice.label}>
              {slice.to ? (
                <Link to={slice.to} className="flex min-h-8 items-center justify-between gap-2 hover:underline">
                  {row}
                </Link>
              ) : (
                <div className="flex justify-between gap-2">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
