/**
 * Reads and checks activities: the built-in ones from `activities.yml`, and
 * people's own, which use the same format and may replace a built-in by id.
 */
import { dump, load } from 'js-yaml';
import text from '../../activities.yml?raw';
import factorsText from './factors.yml?raw';
import { FACTORS, type Activity, type Condition, type FactorId, type Range, type Target, type Weight } from './types';

export interface RawCondition { ideal: Range; limit: Range; weight: Weight }
interface RawSet { hours?: number; light?: string; when?: Partial<Record<FactorId, RawCondition>> }
/** An activity as written in YAML. */
export interface RawActivity extends RawSet { id: string; name: string; icon: string; uses?: string; time?: [number, number]; days?: string[]; target?: string | [number, number] }
interface RawFile { light: Record<string, Omit<RawCondition, 'weight'>>; shared: Record<string, RawSet>; groups: { name: string; color: string; activities: RawActivity[] }[] }

export interface Group { name: string; color: string; activities: Activity[] }
/** How the editor presents a condition. */
export interface Factor { id: FactorId; label: string; unit: string; ends: 'low' | 'high' | 'both'; note?: string; target?: boolean; ideal: Range; limit: Range }

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const BODIES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
export const FACTOR_LIST = load(factorsText) as Factor[];
const OWN = { name: 'My own', color: '#a5d5ea' };
const file = load(text) as RawFile;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const inside = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && value >= low && value <= high;

/** Look a name up among those allowed, listing them when it is not there. */
function find<T>(table: Record<string, T>, name: unknown, what: string, where: string): T {
  if (typeof name === 'string' && Object.hasOwn(table, name)) return table[name] as T;
  throw new Error(`${where}: unknown ${what} "${String(name)}". Use one of: ${Object.keys(table).join(', ')}.`);
}

/** Check a [low, high] pair. */
function range(value: unknown, where: string): Range {
  if (Array.isArray(value) && value.length === 2 && value.every((n) => n === null || (typeof n === 'number' && Number.isFinite(n)))) return [value[0], value[1]] as Range;
  throw new Error(`${where} must look like [low, high], with ~ for no bound.`);
}

/** Check one condition. */
function condition(name: string, value: unknown, where: string): Condition {
  if (!FACTORS.includes(name as FactorId)) throw new Error(`${where}: unknown condition "${name}". Use one of: ${FACTORS.join(', ')}.`);
  if (!isRecord(value)) throw new Error(`${where}: "${name}" needs ideal, limit and weight.`);
  const ideal = range(value.ideal, `${where}: ideal of "${name}"`);
  const limit = range(value.limit, `${where}: limit of "${name}"`);
  if (ideal[0] !== null && ideal[1] !== null && ideal[0] > ideal[1]) throw new Error(`${where}: the ideal of "${name}" runs backwards.`);
  if ((ideal[0] !== null && limit[0] !== null && limit[0] > ideal[0]) || (ideal[1] !== null && limit[1] !== null && limit[1] < ideal[1])) throw new Error(`${where}: the limit of "${name}" is inside its ideal range.`);
  if (value.weight !== 'must' && value.weight !== 'matters' && value.weight !== 'nice') throw new Error(`${where}: the weight of "${name}" must be must, matters or nice.`);
  return { factor: name as FactorId, ideal, limit, weight: value.weight };
}

/** Check a target: a body by name, or right ascension and declination. */
function target(value: unknown, where: string): Target | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && BODIES.includes(value)) return { body: value };
  if (Array.isArray(value) && value.length === 2 && inside(value[0], 0, 24) && inside(value[1], -90, 90)) return { ra: value[0], dec: value[1] };
  throw new Error(`${where}: target must be ${BODIES.join(', ')}, or [right ascension 0 to 24, declination -90 to 90].`);
}

/** Turn a written activity into a usable one, or throw saying what is wrong. */
export function read(raw: unknown, group: { name: string; color: string }): Activity {
  if (!isRecord(raw)) throw new Error('An activity must be a list of settings such as name and icon.');
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) throw new Error('Every activity needs a name.');
  const known = ['id', 'name', 'icon', 'hours', 'light', 'time', 'days', 'uses', 'target', 'when'];
  const stray = Object.keys(raw).find((key) => !known.includes(key));
  if (stray) throw new Error(`${name}: unknown setting "${stray}". Use one of: ${known.join(', ')}.`);
  const base: RawSet = raw.uses === undefined ? {} : find(file.shared, raw.uses, 'shared set', name);
  if (raw.when !== undefined && raw.when !== null && !isRecord(raw.when)) throw new Error(`${name}: "when" must list conditions.`);
  const conditions = Object.entries({ ...base.when, ...(raw.when ?? {}) }).map(([key, value]) => condition(key, value, name));
  const light = raw.light ?? base.light;
  if (light !== undefined) conditions.unshift({ factor: 'sun_height', weight: 'must', ...find(file.light, light, 'light', name) });
  if (!conditions.length) throw new Error(`${name}: add at least one condition.`);
  const aim = target(raw.target, name);
  if (!aim && conditions.some((c) => c.factor === 'target_height' || c.factor === 'moon_distance')) throw new Error(`${name}: needs a target in the sky for its target conditions.`);
  const hours = raw.hours ?? base.hours ?? 1;
  if (!inside(hours, 1, 12) || !Number.isInteger(hours)) throw new Error(`${name}: hours must be a whole number from 1 to 12.`);
  let time: [number, number] | null = null;
  if (raw.time !== undefined && raw.time !== null) {
    const [from, to] = Array.isArray(raw.time) ? raw.time as unknown[] : [];
    if (!inside(from, 0, 23) || !inside(to, 0, 23) || from === to || from % 1 || to % 1) throw new Error(`${name}: time must be two different hours from 0 to 23, such as [9, 18].`);
    time = [from, to];
  }
  let days: number[] | null = null;
  if (raw.days !== undefined && raw.days !== null) {
    if (!Array.isArray(raw.days) || !raw.days.length) throw new Error(`${name}: days must be a list such as [sat, sun].`);
    days = raw.days.map((d) => find(Object.fromEntries(DAYS.map((x, i) => [x, i])), d, 'day', name));
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : slug(name), name,
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : '⭐',
    group: group.name, color: group.color, hours, conditions, target: aim, time, days,
  };
}

/** An id made from a name. */
const slug = (name: string): string => `own-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`;

const same = (a: Range, b: Range): boolean => a[0] === b[0] && a[1] === b[1];

/** The name of a light setting in the file, or undefined for a Sun height of one's own. */
const lightName = (c: Condition): string | undefined => c.weight === 'must' ? Object.keys(file.light).find((k) => { const l = file.light[k]; return l && same(l.ideal, c.ideal) && same(l.limit, c.limit); }) : undefined;

/** The names of light: day, golden, dusk, dark. */
export const LIGHTS = Object.keys(file.light);

/** Write an activity the way the file does, with nothing left to look up. */
export function toRaw(a: Activity): RawActivity {
  const sun = a.conditions.find((c) => c.factor === 'sun_height');
  const light = sun && lightName(sun);
  return {
    id: a.id, name: a.name, icon: a.icon, hours: a.hours,
    ...(light ? { light } : {}),
    ...(a.time ? { time: [...a.time] } : {}),
    ...(a.days ? { days: a.days.map((d) => DAYS[d] as string) } : {}),
    ...(a.target ? { target: 'body' in a.target ? a.target.body : [a.target.ra, a.target.dec] as [number, number] } : {}),
    when: Object.fromEntries(a.conditions.filter((c) => !(light && c === sun)).map((c) => [c.factor, { ideal: [...c.ideal], limit: [...c.limit], weight: c.weight }])),
  };
}

/** YAML with one condition per line and ~ for no bound. */
const write = (value: unknown, flowLevel: number): string => dump(value, { flowLevel, lineWidth: 200 }).replace(/([[ ])null(?=[,\]])/g, '$1~');
/** One activity as YAML, without the id people have no use for. */
export function activityYaml(raw: RawActivity): string {
  const { id: _, ...rest } = raw;
  return write(rest, 2);
}
/** Several activities as YAML. */
export const listYaml = (list: RawActivity[]): string => (list.length ? write(list, 3) : '');

/** Parse YAML with a readable complaint; text with nothing but comments is null. */
export function parse(source: string): unknown {
  if (!source.replace(/^\s*#.*$/gm, '').trim()) return null;
  try { return load(source); } catch (error) { throw new Error(`Not valid YAML: ${error instanceof Error ? error.message.split('\n')[0] : 'check the indentation'}`); }
}

/** Read one activity's YAML, keeping its id. */
export const readActivityYaml = (source: string, id: string): RawActivity => toRaw(read({ ...(parse(source) as object), id }, OWN));

/** Check a list of activities. Entries without an id get one from their name. */
export function readList(value: unknown): RawActivity[] {
  if (!Array.isArray(value)) throw new Error('Start each activity with "- name:".');
  const list = value.map((entry) => toRaw(read(entry, OWN)));
  const twice = list.find((a, i) => list.findIndex((b) => b.id === a.id) !== i);
  if (twice) throw new Error(`"${twice.name}" is there twice.`);
  return list;
}
/** Read a list of activities from YAML. */
export const readListYaml = (source: string): RawActivity[] => readList(parse(source) ?? []);

/** Parse the text of an activities file. */
export const parseActivities = (source: string): Group[] => (load(source) as RawFile).groups.map((g) => ({ name: g.name, color: g.color, activities: g.activities.map((a) => read(a, g)) }));

const BUILT_IN = file.groups.map((g) => ({ name: g.name, color: g.color, activities: g.activities.map((a) => read(a, g)) }));
export const ACTIVITIES = BUILT_IN.flatMap((g) => g.activities);
export const isBuiltIn = (id: string): boolean => ACTIVITIES.some((a) => a.id === id);

/** Every group with someone's own changes applied and their additions first. */
export function groupsWith(own: RawActivity[]): Group[] {
  // An entry saved before a change to the format may no longer read; leave it out rather than fail.
  const mine = own.flatMap((raw) => { try { return [read(raw, OWN)]; } catch { return []; } });
  const groups = BUILT_IN.map((g) => ({ ...g, activities: g.activities.map((a) => { const changed = mine.find((m) => m.id === a.id); return changed ? { ...changed, group: g.name, color: g.color } : a; }) }));
  const added = mine.filter((m) => !isBuiltIn(m.id));
  return added.length ? [{ ...OWN, activities: added }, ...groups] : groups;
}

/** A blank activity to start from. */
export const blankActivity = (): Activity => read({
  id: `own-${crypto.randomUUID().slice(0, 8)}`, name: 'New', icon: '⭐', hours: 2, light: 'day',
  when: Object.fromEntries(FACTOR_LIST.slice(0, 2).map(({ id, ideal, limit }) => [id, { ideal, limit, weight: 'must' }])),
}, OWN);
/** The Sun-height condition for a named light. */
export const lightCondition = (name: string): Condition => ({ factor: 'sun_height', weight: 'must', ...structuredClone(find(file.light, name, 'light', 'Light')) });
export const lightOf = (a: Activity): string => { const sun = a.conditions.find((c) => c.factor === 'sun_height'); return sun ? lightName(sun) ?? 'own' : ''; };
