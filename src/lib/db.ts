/**
 * What the user saves stays in this browser's IndexedDB: one record per
 * profile, plus which profile was last open and the latest forecasts.
 */
import type { CalendarId } from './calendars';
import type { RawActivity } from './engine/catalog';
import type { Place } from './engine/types';

/** One person's ticked activities and place. Google profiles are keyed by account. */
export interface Profile {
  id: string; name: string;
  kind: 'google' | 'device';
  email: string;
  place: Place | null;
  /** Ids from `activities.yml`. */
  picked: string[];
  /** Activities they added, and built-in ones they changed (same id). */
  own: RawActivity[];
  /** The calendar they last added to, offered first next time. */
  calendar: CalendarId | null;
}

/** An empty profile. */
export const newProfile = (name: string, google?: { id: string; email: string }): Profile => ({
  id: google ? `google:${google.id}` : crypto.randomUUID(),
  name, kind: google ? 'google' : 'device', email: google?.email ?? '', place: null, picked: [], own: [], calendar: null,
});

/** A stored record with anything it lacks filled in. */
const complete = (p: Profile): Profile => ({ id: p.id, name: p.name, kind: p.kind, email: p.email, place: p.place ?? null, picked: p.picked ?? [], own: p.own ?? [], calendar: p.calendar ?? null });

let opened: Promise<IDBDatabase> | undefined;

/** Open the database once, creating its stores on first use. */
function database(): Promise<IDBDatabase> {
  return (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('dowhen', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('profiles', { keyPath: 'id' });
      request.result.createObjectStore('settings');
    };
    request.onblocked = () => reject(new Error('Close other tabs of this app and reload.'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

/** Run one request in its own transaction. */
async function run<T>(name: 'profiles' | 'settings', mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(name, mode);
    const request = action(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const listProfiles = (): Promise<Profile[]> => run('profiles', 'readonly', (s) => s.getAll() as IDBRequest<Profile[]>).then((all) => all.map(complete));
export const getProfile = (id: string): Promise<Profile | undefined> => run('profiles', 'readonly', (s) => s.get(id) as IDBRequest<Profile | undefined>).then((p) => p && complete(p));
export const putProfile = (profile: Profile): Promise<IDBValidKey> => run('profiles', 'readwrite', (s) => s.put(profile));
export const removeProfile = (id: string): Promise<undefined> => run('profiles', 'readwrite', (s) => s.delete(id));
/** Read a setting or a cached forecast. */
export const cached = <T>(key: string): Promise<T | undefined> => run('settings', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
/** Save a setting or a forecast. */
export const store = (key: string, value: unknown): Promise<IDBValidKey> => run('settings', 'readwrite', (s) => s.put(value, key));
