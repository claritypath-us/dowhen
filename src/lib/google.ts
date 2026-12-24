/**
 * Google sign-in and Calendar, straight from the browser with Google Identity
 * Services. The access token lives in memory for its hour and is never stored.
 */
import type { NewEvent } from './calendars';
import { config } from './config';

interface TokenReply { access_token: string; expires_in: string | number; scope: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (options?: { prompt?: string; login_hint?: string }) => void }
interface Oauth2 {
  initTokenClient: (options: {
    client_id: string; scope: string; callback: (reply: TokenReply) => void; error_callback: (error: { type: string }) => void;
  }) => TokenClient;
}
declare global { interface Window { google?: { accounts: { oauth2: Oauth2 } } } }

export interface Account { id: string; name: string; email: string }

const { google } = config;
const CALENDAR_SCOPE = google.scopes.find((s) => s.includes('/auth/calendar')) ?? '';

/** Whether this deployment has a Google client ID. */
export const googleReady = Boolean(google.client_id);

let token: { value: string; expires: number; calendar: boolean; account: string } | null = null;
let script: Promise<void> | undefined;

/** Load Google's script ahead of the click, so the popup is not blocked. */
export function prepareGoogle(): Promise<void> {
  if (!googleReady) return Promise.resolve();
  return (script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = google.script_url;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => { script = undefined; tag.remove(); reject(new Error('Google sign-in did not load. Check your connection.')); };
    document.head.append(tag);
  }));
}

/** Whether calendar calls for this account can be made without a popup. */
export const hasToken = (accountId: string): boolean => Boolean(token && token.calendar && token.account === accountId && token.expires > Date.now());

/** Forget the token, for signing out. */
export const forgetToken = (): void => { token = null; };

/** Ask Google for a token; opens its popup. */
async function requestToken(hint?: string): Promise<TokenReply> {
  await prepareGoogle();
  const oauth2 = window.google?.accounts.oauth2;
  if (!oauth2) throw new Error('Google sign-in did not load.');
  return new Promise((resolve, reject) => {
    oauth2.initTokenClient({
      client_id: google.client_id,
      scope: google.scopes.join(' '),
      callback: (reply) => (reply.error ? reject(new Error(reply.error_description ?? 'Google declined the sign-in.')) : resolve(reply)),
      error_callback: ({ type }) => reject(new Error(type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups and try again.' : 'The Google window was closed before finishing.')),
    }).requestAccessToken(hint ? { prompt: '', login_hint: hint } : { prompt: 'select_account' });
  });
}

/** Call a Google API with the current token. */
async function call<T>(url: string, value: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${value}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (response.ok) return response.json() as Promise<T>;
  if (response.status === 401) token = null;
  const detail = await response.json().then((b: { error?: { message?: string } }) => b.error?.message).catch(() => undefined);
  throw new Error(detail ?? `Google answered ${response.status}.`);
}

/** Sign in, or renew the hour-long token when `hint` names the account. */
export async function signIn(hint?: string): Promise<Account> {
  const reply = await requestToken(hint);
  const who = await call<{ sub: string; name?: string; email?: string }>(google.userinfo_url, reply.access_token);
  token = {
    value: reply.access_token,
    // A minute early, so a call never starts with a token about to lapse.
    expires: Date.now() + (Number(reply.expires_in) - 60) * 1000,
    calendar: reply.scope.split(' ').includes(CALENDAR_SCOPE),
    account: who.sub,
  };
  return { id: who.sub, name: who.name ?? who.email ?? 'Google user', email: who.email ?? '' };
}

/** A calendar token for this account, asking again if the hour has passed. */
async function calendarToken(account: Account): Promise<string> {
  if (!hasToken(account.id)) {
    const who = await signIn(account.email);
    if (who.id !== account.id) {
      token = null;
      throw new Error(`Choose ${account.email} in the Google window, or switch profile first.`);
    }
  }
  if (!token?.calendar) throw new Error('Calendar permission was not granted. Try again and tick the calendar box.');
  return token.value;
}

const eventsUrl = `${google.calendar_api}/calendars/${encodeURIComponent(google.calendar_id)}/events`;

/** Create an event; returns its Google Calendar address. */
export async function addEvent(account: Account, event: NewEvent): Promise<string> {
  const value = await calendarToken(account);
  const time = (unix: number) => ({ dateTime: new Date(unix * 1000).toISOString(), timeZone: event.timeZone });
  const created = await call<{ htmlLink: string }>(eventsUrl, value, {
    method: 'POST',
    body: JSON.stringify({
      summary: event.title, description: event.description, location: event.location,
      start: time(event.start), end: time(event.end),
      extendedProperties: { private: { dowhen: event.activityId } },
    }),
  });
  return created.htmlLink;
}
