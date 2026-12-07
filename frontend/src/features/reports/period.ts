/** Date range and preset rules for reports; dates are Manila calendar strings, not instants. */
import { addDays } from '@/lib/dates';

export type ReportPreset = 'this-month' | 'last-month' | 'this-year' | 'custom';

/** A report period uses inclusive Manila business dates. */
export interface ReportPeriod {
  from: string;
  to: string;
}

/** Returns whether a string is a real `yyyy-MM-dd` calendar date. */
export function isCalendarDay(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Counts both ends of a date range using UTC only for calendar arithmetic. */
export function inclusiveDays(from: string, to: string): number {
  // UTC is used only for whole-day arithmetic so Manila calendar dates cannot shift at midnight.
  const start = from.split('-').map(Number) as [number, number, number];
  const end = to.split('-').map(Number) as [number, number, number];
  return (Date.UTC(end[0], end[1] - 1, end[2]) - Date.UTC(start[0], start[1] - 1, start[2])) / 86_400_000 + 1;
}

/** Groups periods over about two months by month so the chart and table stay readable. */
export function defaultGranularity(from: string, to: string): 'DAY' | 'MONTH' {
  return inclusiveDays(from, to) > 62 ? 'MONTH' : 'DAY';
}

/** Gives the date range for a named report preset using the current Manila business date. */
export function rangeForPreset(preset: Exclude<ReportPreset, 'custom'>, today: string): ReportPeriod {
  const monthStart = today.slice(0, 7) + '-01';
  if (preset === 'last-month') {
    const lastDay = addDays(monthStart, -1);
    return { from: lastDay.slice(0, 7) + '-01', to: lastDay };
  }
  if (preset === 'this-year') return { from: today.slice(0, 4) + '-01-01', to: today };
  return { from: monthStart, to: today };
}

/** Detects a named preset so the period selector reflects dates loaded from a shared URL. */
export function presetForRange(period: ReportPeriod, today: string): ReportPreset {
  for (const preset of ['this-month', 'last-month', 'this-year'] as const) {
    const candidate = rangeForPreset(preset, today);
    if (candidate.from === period.from && candidate.to === period.to) return preset;
  }
  return 'custom';
}

/** Explains a range that must not be sent to the report API. */
export function reportRangeError(from: string, to: string): string | undefined {
  if (from > to) return 'The start date must be before or the same as the end date.';
  if (inclusiveDays(from, to) > 366) return 'Choose a period of 366 days or fewer.';
  return undefined;
}
