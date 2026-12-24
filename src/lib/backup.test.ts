import { describe, expect, it } from 'vitest';
import { applyBackup, backupText, readBackup } from './backup';
import { CALENDARS, eventLink } from './calendars';
import { newProfile } from './db';
import { readListYaml } from './engine/catalog';

const own = readListYaml('- name: Drone\n  icon: 🚁\n  days: [sat]\n  light: day\n  when: {wind: {ideal: [0, 8], limit: [~, 18], weight: must}}');
const id = own[0]?.id ?? '';
const place = { name: 'Atlanta, Georgia', lat: 33.75, lon: -84.39 };

describe('backup', () => {
  it('comes back as it was, without name or email', () => {
    const text = backupText({ ...newProfile('Test Person', { id: '1', email: 'test@example.com' }), place, own, picked: ['hiking', id] });
    expect(readBackup(text)).toEqual({ place, own, picked: ['hiking', id] });
    expect(text).not.toMatch(/Test Person|example\.com/);
  });
  it('adds to a profile without removing anything', () => {
    const mine = readListYaml('- name: Kites\n  light: day');
    const profile = { ...newProfile('x'), own: [...mine, { ...own[0]!, name: 'Old' }], picked: ['saturn'], place: { name: 'Home', lat: 1, lon: 2 } };
    applyBackup(profile, { place, own, picked: ['saturn', id] });
    expect(profile.own.map((a) => a.name)).toEqual(['Kites', 'Drone']);
    expect(profile.picked).toEqual(['saturn', id]);
    expect(profile.place.name).toBe('Home');
  });
  it('explains files it cannot use', () => {
    for (const text of ['', 'hello', '[1, 2]', 'a: [', '\u0000PNG']) expect(() => readBackup(text)).toThrow('not a DOWHEN backup');
    expect(() => readBackup('{app: DOWHEN, version: 9}')).toThrow('another version');
    expect(() => readBackup('{app: DOWHEN, version: 1, place: {name: X, lat: 99, lon: 0}}')).toThrow('place');
    expect(() => readBackup('{app: DOWHEN, version: 1, activities: [{name: X, light: gone}]}')).toThrow('unknown light');
    expect(readBackup('{app: DOWHEN, version: 1, picked: [gone, 3]}').picked).toEqual([]);
  });
});

describe('calendar links', () => {
  const start = Date.UTC(2027, 0, 2, 20) / 1000;
  const event = { title: '🥾 Hiking & tea + cake', description: 'Good weather', location: place.name, start, end: start + 7200, timeZone: 'America/New_York', activityId: 'hiking' };
  it('fills in each provider', () => {
    const [google, microsoft, yahoo] = CALENDARS.map((c) => new URL(eventLink(c, event)).searchParams);
    expect([google?.get('text'), microsoft?.get('subject'), yahoo?.get('title')]).toEqual(Array(3).fill(event.title));
    expect(google?.get('dates')).toBe('20270102T200000Z/20270102T220000Z');
    expect([microsoft?.get('startdt'), microsoft?.get('enddt')]).toEqual(['2027-01-02T20:00:00Z', '2027-01-02T22:00:00Z']);
    expect([yahoo?.get('st'), yahoo?.get('et')]).toEqual(['20270102T200000Z', '20270102T220000Z']);
    for (const c of CALENDARS) expect(eventLink(c, event)).not.toContain('+');
  });
});
