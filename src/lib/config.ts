/** Deployment settings, read from `src/config.yml` at build time. */
import { load } from 'js-yaml';
import text from '../config.yml?raw';
import type { CalendarId } from './calendars';

/** Shape of `src/config.yml`. */
export interface Config {
  google: {
    client_id: string; script_url: string; scopes: string[]; calendar_id: string;
    calendar_api: string; userinfo_url: string;
  };
  calendars: Record<CalendarId, { name: string; url: string }>;
  weather: {
    forecast_url: string; air_quality_url: string; geocoding_url: string;
    forecast_days: number; air_quality_days: number; refresh_minutes: number;
  };
  calendar: { ideal_from: number; day_starts_at: number };
}

export const config = load(text) as Config;
