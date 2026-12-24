/** Pre-filled "new event" pages. The person saves in their own calendar, so the app needs no sign-in. */
import { config } from './config';

export interface NewEvent { title: string; description: string; location: string; start: number; end: number; timeZone: string; activityId: string }

export const CALENDARS = ['google', 'microsoft', 'yahoo'] as const;
export type CalendarId = (typeof CALENDARS)[number];

/** The button text for a calendar, such as "Google Calendar". */
export const calendarName = (id: CalendarId): string => config.calendars[id].name;

const iso = (unix: number): string => new Date(unix * 1000).toISOString().replace(/\.\d+/, '');
const compact = (unix: number): string => iso(unix).replace(/[-:]/g, '');

/** What each provider calls the parts of an event. */
const FIELDS: Record<CalendarId, (e: NewEvent) => Record<string, string>> = {
  google: (e) => ({ action: 'TEMPLATE', text: e.title, dates: `${compact(e.start)}/${compact(e.end)}`, details: e.description, location: e.location, ctz: e.timeZone }),
  microsoft: (e) => ({ path: '/calendar/action/compose', rru: 'addevent', subject: e.title, startdt: iso(e.start), enddt: iso(e.end), body: e.description, location: e.location }),
  yahoo: (e) => ({ v: '60', title: e.title, st: compact(e.start), et: compact(e.end), desc: e.description, in_loc: e.location }),
};

/** The address of a provider's new-event page with this event filled in. */
export function eventLink(id: CalendarId, event: NewEvent): string {
  // Outlook shows a "+" as it is, so spaces have to be %20.
  return `${config.calendars[id].url}?${new URLSearchParams(FIELDS[id](event)).toString().replaceAll('+', '%20')}`;
}
