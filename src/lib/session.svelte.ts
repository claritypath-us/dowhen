/** The open profile, shared by every screen. */
import { cached, getProfile, newProfile, putProfile, store, type Profile } from './db';
import { forgetToken, type Account } from './google';

const LAST = 'lastProfile';

export const session = $state<{ profile: Profile | null; problem: string }>({ profile: null, problem: '' });

/** A readable message from whatever was thrown. */
export const message = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');

/** Open a profile and reopen it on the next visit. IndexedDB cannot store a `$state` proxy, so a plain copy is saved. */
export async function open(chosen: Profile): Promise<void> {
  const profile = $state.snapshot(chosen) as Profile;
  await putProfile(profile);
  await store(LAST, profile.id);
  session.profile = profile;
}

/** Reopen the profile used last on this device, if it was not closed. */
export async function restore(): Promise<void> {
  const id = await cached<string>(LAST);
  if (id) session.profile = (await getProfile(id)) ?? null;
}

/** Close the profile and drop the Google token. The profile stays on the device. */
export async function close(): Promise<void> {
  forgetToken();
  session.profile = null;
  await store(LAST, '');
}

/** Open the profile of a Google account, creating it the first time. */
export async function openAccount(account: Account): Promise<void> {
  const kept = await getProfile(`google:${account.id}`);
  await open(kept ? { ...kept, name: account.name, email: account.email } : newProfile(account.name, account));
}

/** Change the open profile and save it. A failed save is shown, not swallowed. */
export function change(edit: (profile: Profile) => void): void {
  if (!session.profile) return;
  edit(session.profile);
  putProfile($state.snapshot(session.profile) as Profile)
    .then(() => (session.problem = ''))
    .catch((error: unknown) => (session.problem = `Your last change was not saved: ${message(error)}`));
}

/** The Google account behind a profile, or null for one kept on the device. */
export const accountOf = (profile: Profile): Account | null =>
  profile.kind === 'google' ? { id: profile.id.slice('google:'.length), name: profile.name, email: profile.email } : null;
