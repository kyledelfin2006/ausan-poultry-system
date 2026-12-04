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
