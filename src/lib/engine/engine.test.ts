import { Body, Observer, SearchAltitude, SearchMoonPhase } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { toForecast } from '../weather';
import { moonIcon, skyAt, targetAt } from './astro';
import { ACTIVITIES, activityYaml, FACTOR_LIST, groupsWith, listYaml, parseActivities, read, readActivityYaml, readListYaml, toRaw } from './catalog';
import { conditionScore, findWindows, hourScore, inHours, layHours, placeLanes } from './score';
import { addDays, localTime } from './time';
import { FACTORS, type Activity, type Condition, type FactorId, type Forecast, type Window } from './types';

const ATLANTA = { lat: 33.75, lon: -84.39 };
const ZONE = 'America/New_York';
const DAWN = 6;
const unix = (iso: string): number => Date.parse(iso) / 1000;
const activity = (id: string): Activity => ACTIVITIES.find((a) => a.id === id) as Activity;

/** Days of the same weather every hour, from local midnight in Atlanta. */
function steady(start: string, days: number, values: Partial<Record<FactorId, number>>): Forecast {
  const time = Array.from({ length: days * 24 }, (_, i) => unix(start) + i * 3600);
  return { timeZone: ZONE, fetched: 0, time, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, time.map(() => v)])) };
}
const CLEAR = { clouds: 0, gusts: 3, dew_margin: 14, rain: 0, temperature: 60, wind: 3, rain_before: 0, rain_after: 0, jet_stream: 25, humidity: 50 };
const windowsFor = (a: Activity, forecast: Forecast, now = 0): Window[] => findWindows(a, ATLANTA, forecast, layHours(ATLANTA, forecast, DAWN), DAWN, 70, now);

describe('conditions', () => {
  it('fades from the ideal to the limit', () => {
    const at = (v: number) => conditionScore(v, { ideal: [10, 20], limit: [0, 30] });
    expect([at(15), at(5), at(0), at(25), at(35)]).toEqual([1, 0.5, 0, 0.5, 0]);
    expect(conditionScore(11, { ideal: [null, 10], limit: [null, null] })).toBe(0);
  });
  it('lets a failed must cap the score, and gives none when a must is unknown', () => {
    const list: Condition[] = [
      { factor: 'clouds', weight: 'must', ideal: [null, 10], limit: [null, 50] },
      { factor: 'wind', weight: 'nice', ideal: [null, 10], limit: [null, 50] },
    ];
    const score = (r: Partial<Record<FactorId, number>>) => hourScore(list, (f) => r[f]);
    expect([score({ clouds: 60, wind: 0 }), score({ clouds: 30, wind: 0 }), score({ clouds: 0 }), score({ wind: 0 })]).toEqual([0, 50, 100, 0]);
  });
  it('handles hours across midnight', () => {
    expect([inHours(23, [18, 2]), inHours(1, [18, 2]), inHours(2, [18, 2]), inHours(12, null)]).toEqual([true, true, false, true]);
  });
});

describe('sky', () => {
  it('puts the end of twilight at 18 degrees below the horizon', () => {
    const dark = SearchAltitude(Body.Sun, new Observer(33.75, -84.39, 0), -1, new Date('2026-12-24T17:00:00Z'), 1, -18);
    expect(skyAt([(dark?.date.getTime() ?? 0) / 1000], ATLANTA.lat, ATLANTA.lon).sunAlt[0]).toBeCloseTo(-18, 1);
  });
  it('puts Andromeda nearly overhead and Polaris at the latitude', () => {
    const times = Array.from({ length: 96 }, (_, i) => unix('2026-10-10T16:00:00Z') + i * 900);
    const m31 = Math.max(...targetAt({ ra: 0.712, dec: 41.27 }, times, ATLANTA.lat, ATLANTA.lon).altitude);
    expect(m31).toBeGreaterThan(81.5);
    expect(m31).toBeLessThan(83.5);
    expect(Math.abs((targetAt({ ra: 2.53, dec: 89.264 }, times, ATLANTA.lat, ATLANTA.lon).altitude[0] as number) - 33.75)).toBeLessThan(1);
  });
});

describe('windows', () => {
  const newMoon = SearchMoonPhase(0, new Date('2026-10-01T00:00:00Z'), 40)?.date as Date;
  const day = localTime(newMoon.getTime() / 1000, ZONE).date;
  const dark = steady(`${day}T04:00:00Z`, 3, CLEAR);
  const bright = steady(`${addDays(day, 14)}T04:00:00Z`, 3, CLEAR);

  it('finds Andromeda at new Moon but not at full Moon, and Saturn at both', () => {
    expect([moonIcon(newMoon.getTime() / 1000), moonIcon(newMoon.getTime() / 1000 + 14.7 * 86400)]).toEqual(['🌑', '🌕']);
    expect(windowsFor(activity('m31'), dark).length).toBeGreaterThan(0);
    expect(windowsFor(activity('m31'), bright).filter((w) => w.day === addDays(day, 15))).toHaveLength(0);
    expect(windowsFor(activity('saturn'), dark).length).toBeGreaterThan(0);
    expect(windowsFor(activity('saturn'), bright).length).toBeGreaterThan(0);
  });
  it('keeps a night together on the day it starts', () => {
    const night = windowsFor(activity('m31'), dark).filter((w) => w.day === addDays(day, 1));
    expect(night).toHaveLength(1);
    expect(localTime(night[0]?.end as number, ZONE).date).toBe(addDays(day, 2));
    const thatDay = new Date(`${addDays(day, 1)}T00:00:00Z`).getUTCDay();
    expect(windowsFor({ ...activity('m31'), days: [thatDay] }, dark).map((w) => w.day)).toEqual([addDays(day, 1)]);
  });
  it('finds nothing under cloud, or when cloud is not forecast', () => {
    const { clouds: _, ...rest } = CLEAR;
    expect(windowsFor(activity('m31'), steady(`${day}T04:00:00Z`, 3, { ...CLEAR, clouds: 90 }))).toHaveLength(0);
    expect(windowsFor(activity('m31'), steady(`${day}T04:00:00Z`, 3, rest))).toHaveLength(0);
  });
  it('offers hiking by day, long enough, and not in the past', () => {
    const windows = windowsFor(activity('hiking'), dark);
    expect(windows).toHaveLength(3);
    for (const w of windows) { expect(w.to - w.from).toBeGreaterThanOrEqual(4); expect(w.to).toBeLessThan(14); }
    expect(windowsFor(activity('hiking'), dark, windows[1]?.start)).toHaveLength(2);
  });
  it('sets overlapping windows side by side', () => {
    const w = (from: number, to: number) => ({ from, to }) as Window;
    expect(placeLanes([w(0, 4), w(2, 6), w(4, 5), w(6, 8)]).map((p) => [p.lane, p.lanes])).toEqual([[0, 2], [1, 2], [0, 2], [0, 1]]);
  });
});

describe('activities.yml', () => {
  it('has unique ids and icons, and targets the engine can find', () => {
    expect(new Set(ACTIVITIES.map((a) => a.id)).size).toBe(ACTIVITIES.length);
    expect(new Set(ACTIVITIES.map((a) => a.icon)).size).toBe(ACTIVITIES.length);
    for (const a of ACTIVITIES) if (a.target) expect(targetAt(a.target, [0], 0, 0).altitude[0]).toBeTypeOf('number');
  });
  it('says what is wrong with a bad entry', () => {
    const file = (when: string) => `light: {}\nshared: {}\ngroups: [{name: G, color: red, activities: [{id: x, name: X, icon: x, when: {${when}}}]}]`;
    expect(() => parseActivities(file('luck: {ideal: [0, 1], limit: [0, 2], weight: must}'))).toThrow('X: unknown condition "luck"');
    expect(() => parseActivities(file('wind: {ideal: [0, 9], limit: [0, 2], weight: must}'))).toThrow('inside its ideal');
    expect(() => parseActivities(file('target_height: {ideal: [9, ~], limit: [2, ~], weight: must}'))).toThrow('needs a target');
  });
});

describe('own activities', () => {
  const drone = '- name: Drone\n  icon: 🚁\n  light: day\n  days: [sat]\n  when:\n    wind: {ideal: [0, 8], limit: [~, 18], weight: must}\n';
  it('writes every built-in as YAML that reads back the same', () => {
    for (const a of ACTIVITIES) {
      const yaml = activityYaml(toRaw(a));
      expect(yaml).not.toContain('null');
      expect(read(readActivityYaml(yaml, a.id), { name: a.group, color: a.color })).toEqual(a);
    }
    const list = ACTIVITIES.map(toRaw);
    expect(readListYaml(listYaml(list))).toEqual(list);
    expect(readListYaml(listYaml([]))).toEqual([]);
  });
  it('adds new ones first and changes built-in ones in place', () => {
    const own = [...readListYaml(drone), { ...toRaw(activity('hiking')), name: 'Long hike' }];
    const groups = groupsWith(own);
    expect(groups[0]).toMatchObject({ name: 'My own', activities: [{ name: 'Drone', days: [6] }] });
    expect(groups[1]?.activities[0]).toMatchObject({ id: 'hiking', name: 'Long hike', group: 'Outdoors' });
    expect(groupsWith([{ id: 'x', name: 'Broken', icon: 'x', light: 'gone' }])).toEqual(groupsWith([]));
  });
  it('explains mistakes', () => {
    expect(() => readListYaml('name: X')).toThrow('- name:');
    expect(() => readListYaml('- name: [')).toThrow('Not valid YAML');
    expect(() => readListYaml('- name: X\n  colour: red')).toThrow('unknown setting "colour"');
    expect(() => readListYaml('- name: X\n  light: constructor')).toThrow('unknown light');
    expect(() => readListYaml('- name: X\n  when: {wind: {ideal: 5, limit: [~, 9], weight: must}}')).toThrow('[low, high]');
    expect(() => readListYaml(drone + drone)).toThrow('twice');
  });
  it('offers an editor entry for every condition but light', () => {
    expect(FACTOR_LIST.map((f) => f.id).sort()).toEqual(FACTORS.filter((f) => f !== 'sun_height').sort());
  });
});

describe('forecast conversion', () => {
  it('shifts rain to the hour it falls in and looks a day back and ahead', () => {
    const time = Array.from({ length: 60 }, (_, i) => i * 3600);
    const { values } = toForecast({ timezone: ZONE, hourly: {
      time, temperature_2m: time.map(() => 50), dew_point_2m: time.map(() => 40), visibility: time.map(() => 52800),
      precipitation: time.map((_, i) => (i === 30 ? 0.5 : 0)), precipitation_probability: time.map((_, i) => (i === 30 ? 80 : 0)),
    } }, null, 0);
    expect([values.rain?.[29], values.rain?.[30]]).toEqual([80, 0]);
    expect([29, 30, 53, 54].map((i) => values.rain_before?.[i])).toEqual([0, 0.5, 0.5, 0]);
    expect([5, 6, 30, 50].map((i) => values.rain_after?.[i])).toEqual([0, 80, 0, null]);
    expect([values.dew_margin?.[0], values.visibility?.[0], values.air_quality?.[0]]).toEqual([10, 10, null]);
  });
});
