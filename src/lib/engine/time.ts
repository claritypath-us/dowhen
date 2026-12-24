/** Local dates and hours in a place's time zone. Dates are `YYYY-MM-DD` text. */

const formatters = new Map<string, Intl.DateTimeFormat>();

/** A cached formatter: building one is slow, and the calendar needs hundreds of dates. */
function formatter(timeZone: string, options: Intl.DateTimeFormatOptions, locale?: string): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${timeZone}|${JSON.stringify(options)}`;
  let found = formatters.get(key);
  if (!found) formatters.set(key, (found = new Intl.DateTimeFormat(locale, { ...options, timeZone })));
  return found;
}

/** The local date and hour of a moment. */
export function localTime(unix: number, timeZone: string): { date: string; hour: number } {
  const parts = formatter(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }, 'en-CA')
    .formatToParts(unix * 1000);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

/** The date `days` after another. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Weekday of a date, 0 = Sunday. */
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();



/** "Thu, Dec 24" in the reader's own language and order. */
export const dayLabel = (date: string): string =>
  formatter('UTC', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00Z`));

/** "7 PM" or "19:00", following the reader's locale; minutes appear when there are any. */
export function clock(unix: number, timeZone: string): string {
  const whole = new Date(unix * 1000).getUTCMinutes() === 0;
  return formatter(timeZone, whole ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' }).format(unix * 1000);
}

/** An hour of the day, 0-23, as the reader writes it. */
export const hourLabel = (hour: number): string => clock(Date.UTC(2026, 0, 1, hour) / 1000, 'UTC');
