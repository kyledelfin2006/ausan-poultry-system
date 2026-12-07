/** Manila business dates. Never use toISOString() for a calendar date: it shifts to UTC. */
import { clock } from './clock';

const TIME_ZONE = 'Asia/Manila';

const isoDate = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeOfDay = new Intl.DateTimeFormat('en-PH', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('en-PH', { timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' });

/** Today's Manila calendar date as `yyyy-MM-dd`. */
export function manilaToday(nowMs: number = clock.now()): string {
  return isoDate.format(nowMs);
}

/** A time such as "5:40 PM" in Manila. */
export function formatTime(instant: string | number): string {
  return timeOfDay.format(typeof instant === 'string' ? Date.parse(instant) : instant);
}

/** A date and time such as "Dec 4, 2026, 5:40 PM" in Manila. */
export function formatDateTime(instant: string | number): string {
  return dateTime.format(typeof instant === 'string' ? Date.parse(instant) : instant);
}

/** Adds whole days to a `yyyy-MM-dd` calendar date (no time zone involved: it is pure calendar arithmetic). */
export function addDays(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split('-').map(Number) as [number, number, number];
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}

const dayLabel = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', dateStyle: 'medium' });

/** A calendar date such as "Dec 4, 2026" from `yyyy-MM-dd`, without shifting it across time zones. */
export function formatDay(isoDay: string): string {
  return dayLabel.format(Date.parse(`${isoDay}T00:00:00Z`));
}

const monthLabel = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', month: 'short', year: 'numeric' });

/** A calendar month such as "Dec 2026" from any `yyyy-MM-dd` day in it. */
export function formatMonth(isoDay: string): string {
  return monthLabel.format(Date.parse(`${isoDay}T00:00:00Z`));
}

const localParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Now in Manila as a `datetime-local` value (`yyyy-MM-ddTHH:mm`). */
export function manilaNowLocal(nowMs: number = clock.now()): string {
  const p = Object.fromEntries(localParts.formatToParts(nowMs).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * Converts a Manila wall-clock `datetime-local` value to a UTC instant for the API. Manila has been UTC+8 all year
 * since 1978 (no daylight saving), so the offset is fixed.
 */
export function manilaLocalToInstant(local: string): string {
  return new Date(`${local}:00+08:00`).toISOString();
}

/** Whether a string, such as an address parameter, is a real `yyyy-MM-dd` calendar date. */
export function isCalendarDay(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
