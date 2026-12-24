/**
 * Turns an activity's conditions and an hourly forecast into ideal windows.
 * Pure: no DOM, storage or network.
 *
 * An hour's score is the weighted average of its conditions, but never higher
 * than its weakest "must", so one spoiled essential cannot be averaged away.
 */
import { skyAt, targetAt, type Sky } from './astro';
import { addDays, localTime, weekday } from './time';
import type { Activity, Condition, FactorId, Forecast, Hour, Place, Weight, Window } from './types';

export const HOUR = 3600;
const WEIGHTS: Record<Weight, number> = { must: 3, matters: 2, nice: 1 };

/** How well a value meets a condition, 0 to 1. */
export function conditionScore(value: number, { ideal, limit }: Pick<Condition, 'ideal' | 'limit'>): number {
  const side = (over: number, room: number): number => (over <= 0 ? 1 : room <= 0 ? 0 : Math.max(0, 1 - over / room));
  const [idealLow, idealHigh] = ideal;
  const [limitLow, limitHigh] = limit;
  // An ideal without a limit fades nowhere: anything beyond it fails.
  const low = idealLow === null ? 1 : side(idealLow - value, idealLow - (limitLow ?? idealLow));
  const high = idealHigh === null ? 1 : side(value - idealHigh, (limitHigh ?? idealHigh) - idealHigh);
  return Math.min(low, high);
}

/**
 * Score of one hour, 0-100. Without a forecast for an essential a score would
 * be a guess, so the hour gets none; air quality is the exception, as it is
 * only ever known a few days ahead.
 */
export function hourScore(conditions: Condition[], reading: (factor: FactorId) => number | null | undefined): number {
  let total = 0;
  let weights = 0;
  let cap = 1;
  for (const condition of conditions) {
    const value = reading(condition.factor) ?? null;
    if (value === null) {
      if (condition.weight === 'must' && condition.factor !== 'air_quality') return 0;
      continue;
    }
    const score = conditionScore(value, condition);
    total += score * WEIGHTS[condition.weight];
    weights += WEIGHTS[condition.weight];
    if (condition.weight === 'must') cap = Math.min(cap, score);
  }
  return weights ? Math.round(Math.min(total / weights, cap) * 100) : 0;
}

/** Whether an hour of the day is inside a from-to span that may cross midnight. */
export const inHours = (hour: number, span: [number, number] | null): boolean =>
  !span || (span[0] < span[1] ? hour >= span[0] && hour < span[1] : hour >= span[0] || hour < span[1]);

const memory = new Map<string, unknown>();

/** Reuse a computed series; the limit comfortably covers every target in view. */
function remember<T>(key: string, make: () => T): T {
  if (!memory.has(key)) {
    if (memory.size >= 100) memory.clear();
    memory.set(key, make());
  }
  return memory.get(key) as T;
}

type Spot = Pick<Place, 'lat' | 'lon'>;
const spotKey = (place: Spot, forecast: Forecast): string => `${place.lat},${place.lon},${forecast.time[0]},${forecast.time.length}`;
/** The middle of an hour stands for the whole of it. */
const middles = (forecast: Forecast): number[] => forecast.time.map((t) => t + HOUR / 2);
const skyOf = (place: Spot, forecast: Forecast): Sky => remember(spotKey(place, forecast), () => skyAt(middles(forecast), place.lat, place.lon));

/** Every forecast hour, placed on its calendar day. Days start at `dayStart` o'clock. */
export function layHours(place: Spot, forecast: Forecast, dayStart: number): Hour[] {
  const { sunAlt } = skyOf(place, forecast);
  return forecast.time.map((time, i) => {
    const { date, hour } = localTime(time, forecast.timeZone);
    return { time, day: hour < dayStart ? addDays(date, -1) : date, index: (hour - dayStart + 24) % 24, sunHeight: sunAlt[i] ?? 0 };
  });
}

/** Runs of hours, from now on, scoring at least `threshold` and long enough for the activity. */
export function findWindows(activity: Activity, place: Spot, forecast: Forecast, hours: Hour[], dayStart: number, threshold: number, now: number): Window[] {
  const sky = skyOf(place, forecast);
  const { target } = activity;
  const aim = target && remember(`${spotKey(place, forecast)},${JSON.stringify(target)}`, () => targetAt(target, middles(forecast), place.lat, place.lon));
  const series: Partial<Record<FactorId, (number | null)[]>> = {
    ...forecast.values, sun_height: sky.sunAlt, moonlight: sky.moonlight, target_height: aim?.altitude, moon_distance: aim?.moonSep,
  };
  const windows: Window[] = [];
  let run: { hour: Hour; score: number }[] = [];
  const close = (): void => {
    const first = run[0]?.hour;
    if (first && run.length >= activity.hours) {
      windows.push({
        activity, day: first.day, start: first.time, end: first.time + run.length * HOUR, from: first.index, to: first.index + run.length,
        score: Math.round(run.reduce((sum, r) => sum + r.score, 0) / run.length),
      });
    }
    run = [];
  };
  hours.forEach((hour, i) => {
    if (run.length && run.at(-1)?.hour.day !== hour.day) close();
    const allowed = hour.time + HOUR > now && inHours((hour.index + dayStart) % 24, activity.time) && (!activity.days || activity.days.includes(weekday(hour.day)));
    const score = allowed ? hourScore(activity.conditions, (f) => series[f]?.[i]) : 0;
    if (score >= threshold) run.push({ hour, score });
    else close();
  });
  close();
  return windows;
}

/** A window with its place beside the ones it overlaps. */
export interface Placed { window: Window; lane: number; lanes: number }

/** Lay one day's windows side by side where they overlap. */
export function placeLanes(windows: Window[]): Placed[] {
  const placed: Placed[] = [...windows].sort((a, b) => a.from - b.from || b.to - a.to).map((window) => ({ window, lane: 0, lanes: 1 }));
  let group: Placed[] = [];
  let ends: number[] = [];
  const settle = (): void => { for (const p of group) p.lanes = ends.length; group = []; ends = []; };
  for (const p of placed) {
    if (ends.length && p.window.from >= Math.max(...ends)) settle();
    const free = ends.findIndex((end) => end <= p.window.from);
    p.lane = free < 0 ? ends.length : free;
    ends[p.lane] = p.window.to;
    group.push(p);
  }
  settle();
  return placed;
}
