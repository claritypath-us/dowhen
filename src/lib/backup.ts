/** A profile's activities, ticks and place as one YAML file. Name and email stay out of it. */
import { dump } from 'js-yaml';
import type { Profile } from './db';
import { isBuiltIn, parse, readList, type RawActivity } from './engine/catalog';
import type { Place } from './engine/types';

export interface Backup { place: Place | null; picked: string[]; own: RawActivity[] }

const APP = 'DOWHEN';
const VERSION = 1;
const NOT_OURS = 'This is not a DOWHEN backup file.';

/** The text of a backup file. */
export const backupText = ({ place, picked, own }: Backup): string => dump({ app: APP, version: VERSION, place, picked, activities: own }, { flowLevel: 4, lineWidth: 200 });

/** Read a place, or null when there is none. */
function readPlace(value: unknown): Place | null {
  if (value === null || value === undefined) return null;
  const { name, lat, lon } = value as Partial<Place>;
  if (typeof name !== 'string' || typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error('The place in this backup is not valid.');
  return { name, lat, lon };
}

/** Check a backup file's text; throws a readable message if it cannot be used. */
export function readBackup(text: string): Backup {
  let value: unknown;
  try { value = parse(text); } catch { throw new Error(NOT_OURS); }
  if (typeof value !== 'object' || value === null) throw new Error(NOT_OURS);
  const file = value as Record<string, unknown>;
  if (file.app !== APP) throw new Error(NOT_OURS);
  if (file.version !== VERSION) throw new Error('This backup comes from another version of DOWHEN.');
  const own = readList(file.activities ?? []);
  const picked = Array.isArray(file.picked) ? file.picked.filter((id): id is string => typeof id === 'string' && (isBuiltIn(id) || own.some((a) => a.id === id))) : [];
  return { place: readPlace(file.place), picked, own };
}

/** Add a backup to a profile. Nothing is removed; an activity in both takes the backup's version. */
export function applyBackup(profile: Profile, backup: Backup): void {
  profile.own = [...profile.own.filter((a) => !backup.own.some((b) => b.id === a.id)), ...backup.own];
  profile.picked = [...new Set([...profile.picked, ...backup.picked])];
  profile.place ??= backup.place;
}

/** Hand the browser a backup file to save. */
export function downloadBackup(profile: Backup): void {
  const url = URL.createObjectURL(new Blob([backupText(profile)], { type: 'application/yaml' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `dowhen-${new Date().toLocaleDateString('en-CA')}.yml`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
