/** Shared types of the scoring engine. Units are those listed in `activities.yml`. */

/** A lower and an upper bound; null means no bound on that side. */
export type Range = [number | null, number | null];

export const FACTORS = [
  'temperature', 'clouds', 'rain', 'rain_before', 'rain_after', 'wind', 'gusts', 'humidity', 'dew_margin', 'visibility',
  'uv', 'air_quality', 'jet_stream', 'sun_height', 'moonlight', 'target_height', 'moon_distance',
] as const;
export type FactorId = (typeof FACTORS)[number];

export type Weight = 'must' | 'matters' | 'nice';

/** One test: full marks inside `ideal`, falling to zero at `limit`. */
export interface Condition { factor: FactorId; weight: Weight; ideal: Range; limit: Range }

/** Something in the sky: a body the engine computes, or fixed J2000 coordinates. */
export type Target = { body: string } | { ra: number; dec: number };

export interface Place { name: string; lat: number; lon: number }

/** Something to do, and when it is good to do it. */
export interface Activity {
  id: string; name: string; icon: string; group: string; color: string;
  /** Usual length in whole hours; shorter good spells are not offered. */
  hours: number;
  conditions: Condition[];
  target: Target | null;
  /** Hours of the day it may fill, from and to (0-23, may cross midnight); null for any. */
  time: [number, number] | null;
  /** Weekdays it may fall on, 0 = Sunday; null for any. */
  days: number[] | null;
}

/** Hourly weather for a place. `time` is Unix seconds at the start of each hour. */
export interface Forecast { timeZone: string; fetched: number; time: number[]; values: Partial<Record<FactorId, (number | null)[]>> }

/** One hour of the calendar. `day` is the calendar day it is drawn on, which starts at dawn rather than midnight. */
export interface Hour { time: number; day: string; index: number; sunHeight: number }

/** A run of ideal hours on one calendar day. */
export interface Window { activity: Activity; day: string; start: number; end: number; /** Position in the day, in hours from its start. */ from: number; to: number; score: number }
