/**
 * Who is signed in, and keeping their matches in step with their account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { createRemote, supabase } from '@/services/supabase';

import { appStore } from './index';
import { cleanName } from './logic';
import { createAccountStorage, importGuestData, type AccountStorage } from './sync';

export interface AccountUser {
  id: string;
  email: string;
  name: string;
}

/** `disabled`: no online service is set up, so the app works without accounts. */
export type AccountStatus = 'loading' | 'disabled' | 'signedOut' | 'signedIn';
export type SyncStatus = 'idle' | 'syncing' | 'failed';

interface AccountState {
  status: AccountStatus;
  user: AccountUser | null;
  sync: SyncStatus;
  lastSyncedAt: number | null;
}

/** `confirm`: the email address has to be confirmed before logging in. */
type Result = { ok: true } | { ok: false; error: string; confirm?: boolean };

/** What the link in a confirmation email reported when it opened this page. */
export type LinkResult = 'confirmed' | 'expired' | null;

/**
 * public/index.html reads the link before anything else runs, and removes the
 * login it carries from the address bar: people log in themselves.
 */
function readEmailLink(): LinkResult {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const value = (window as { snookerEmailLink?: string }).snookerEmailLink;
  return value === 'confirmed' || value === 'expired' ? value : null;
}

export const emailLink: LinkResult = readEmailLink();

/** Where the link in the email leads. */
function linkTarget(): { emailRedirectTo?: string } {
  const site =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : process.env.EXPO_PUBLIC_WEB_URL;
  return site ? { emailRedirectTo: `${site}/` } : {};
}

export const MIN_PASSWORD = 8;

const USER_KEY = 'snooker/account-user';

const accountStore = createStore<AccountState>()(() => ({ status: 'loading', user: null, sync: 'idle', lastSyncedAt: null }));

export function useAccount<T>(selector: (state: AccountState) => T): T {
  return useStore(accountStore, selector);
}

let storage: AccountStorage | null = null;

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

let running: Promise<boolean> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function scheduleSync(delay = 3000): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delay);
}

/** Sends and fetches changes now. Resolves to false when that was not possible. */
export async function syncNow(): Promise<boolean> {
  if (running) {
    again = true;
    return running;
  }
  running = runSync().finally(() => {
    running = null;
    if (again) {
      again = false;
      scheduleSync();
    }
  });
  return running;
}

async function runSync(): Promise<boolean> {
  const target = storage;
  const user = accountStore.getState().user;
  if (!supabase || !target || !user) return false;
  accountStore.setState({ sync: 'syncing' });
  try {
    await appStore.getState().flush();
    const changed = await target.sync(createRemote(supabase, user.id));
    if (target !== storage) return false;
    if (changed) await appStore.getState().reload();
    accountStore.setState({ sync: 'idle', lastSyncedAt: Date.now() });
    return true;
  } catch {
    // Usually no connection. Everything is safe on the device; try again later.
    if (target === storage) accountStore.setState({ sync: 'failed' });
    return false;
  }
}

// ---------------------------------------------------------------------------
// Signing in and out
// ---------------------------------------------------------------------------

async function enter(user: AccountUser): Promise<void> {
  const current = accountStore.getState();
  if (current.status === 'signedIn' && current.user?.id === user.id) return;
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  storage = createAccountStorage(AsyncStorage, user.id, { onChange: () => scheduleSync() });
  await appStore.getState().switchStorage(storage);
  accountStore.setState({ status: 'signedIn', user, sync: 'idle', lastSyncedAt: null });
  void syncNow();
}

async function leave(): Promise<void> {
  storage = null;
  accountStore.setState({ status: 'signedOut', user: null, sync: 'idle', lastSyncedAt: null });
  await AsyncStorage.removeItem(USER_KEY);
  await appStore.getState().switchStorage(AsyncStorage);
}

async function rememberedUser(): Promise<AccountUser | null> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(USER_KEY)) ?? 'null') as Partial<AccountUser> | null;
    return raw && typeof raw.id === 'string' && typeof raw.email === 'string' && typeof raw.name === 'string'
      ? { id: raw.id, email: raw.email, name: raw.name }
      : null;
  } catch {
    return null;
  }
}

let started: Promise<void> | null = null;

/** Called once when the app opens. Works without a connection for someone already signed in. */
export function startAccount(): Promise<void> {
  started ??= start();
  return started;
}

async function start(): Promise<void> {
  if (!supabase) {
    await appStore.getState().hydrate();
    accountStore.setState({ status: 'disabled' });
    return;
  }

  const user = await rememberedUser();
  if (user) {
    await enter(user);
  } else {
    await appStore.getState().hydrate();
    accountStore.setState({ status: 'signedOut' });
  }

  // Signed out elsewhere, or the account was deleted.
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && accountStore.getState().status === 'signedIn') {
      setTimeout(() => void leave(), 0);
    }
  });

  AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncNow();
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('online', () => void syncNow());
  }
  // Retries after the connection was lost.
  setInterval(() => {
    if (accountStore.getState().sync === 'failed') void syncNow();
  }, 60_000);
}

function friendlyError(error: { message: string; code?: string; name?: string }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'The email or password is not right.';
    case 'user_already_exists':
    case 'email_exists':
      return 'There is already an account with this email. Log in instead.';
    case 'weak_password':
      return 'Choose a stronger password.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Enter a valid email address.';
    case 'signup_disabled':
      return 'New accounts are closed at the moment.';
    case 'email_not_confirmed':
      return 'Confirm your email address first, using the link sent to you.';
    case 'over_email_send_rate_limit':
      return 'An email was sent a moment ago. Wait a little before asking for another.';
    case 'email_address_not_authorized':
      return 'The confirmation email could not be sent. Please tell the owner of this app.';
    case 'same_password':
      return 'The new password must be different from the old one.';
    case 'over_request_rate_limit':
      return 'Too many tries. Wait a few minutes and try again.';
  }
  if (/sending confirmation email/i.test(error.message)) {
    return 'The confirmation email could not be sent. Please tell the owner of this app.';
  }
  if (error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(error.message)) {
    return 'No internet connection. Try again when you are online.';
  }
  return error.message;
}

/** Returns what is wrong with the details typed in, or `null`. */
export function checkDetails(details: { name?: string; email: string; password: string }): string | null {
  if (details.name !== undefined && !cleanName(details.name)) return 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(details.email.trim())) return 'Enter a valid email address.';
  if (details.password.length < MIN_PASSWORD) return `The password needs at least ${MIN_PASSWORD} characters.`;
  return null;
}

async function attempt(task: () => Promise<Result>): Promise<Result> {
  try {
    return await task();
  } catch (error) {
    return { ok: false, error: friendlyError(error instanceof Error ? error : new Error('Something went wrong.')) };
  }
}

/** Creates an account. The new person then logs in with it. */
export function signUp(name: string, email: string, password: string): Promise<Result> {
  return attempt(async () => {
    if (!supabase) return { ok: false, error: 'Accounts are not set up.' };
    const cleaned = cleanName(name);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: cleaned }, ...linkTarget() },
    });
    if (error) return { ok: false, error: friendlyError(error) };
    if (!data.session || !data.user) {
      // With confirmation on, an address that is already in use looks like a new one with no identities.
      if (data.user?.identities?.length === 0) return { ok: false, error: friendlyError({ message: '', code: 'email_exists' }) };
      return { ok: false, error: '', confirm: true };
    }
    // Signing up only creates the account. Getting in always takes a log in.
    await supabase.auth.signOut({ scope: 'local' });
    return { ok: true };
  });
}

export function logIn(email: string, password: string): Promise<Result> {
  return attempt(async () => {
    if (!supabase) return { ok: false, error: 'Accounts are not set up.' };
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, error: friendlyError(error), confirm: error.code === 'email_not_confirmed' };
    const address = data.user.email ?? email.trim();
    const name: unknown = data.user.user_metadata.display_name;
    await enter({ id: data.user.id, email: address, name: typeof name === 'string' && name ? name : address.split('@')[0] });
    return { ok: true };
  });
}

export function resendConfirmation(email: string): Promise<Result> {
  return attempt(async () => {
    if (!supabase) return { ok: false, error: 'Accounts are not set up.' };
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: linkTarget() });
    return error ? { ok: false, error: friendlyError(error) } : { ok: true };
  });
}

export function changePassword(password: string): Promise<Result> {
  return attempt(async () => {
    if (!supabase) return { ok: false, error: 'Accounts are not set up.' };
    if (password.length < MIN_PASSWORD) return { ok: false, error: `The password needs at least ${MIN_PASSWORD} characters.` };
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { ok: false, error: friendlyError(error) } : { ok: true };
  });
}

/** Changes that have not reached the account yet. */
export async function unsentChanges(): Promise<number> {
  return storage ? storage.pendingCount() : 0;
}

/**
 * Logs out. Once everything is backed up the copy on this device is removed;
 * otherwise it is kept for the next time this person logs in.
 */
export async function logOut(): Promise<void> {
  const leaving = storage;
  await syncNow();
  // Leave first: the sign-out event then has nothing left to do.
  await leave();
  if (leaving && (await leaving.pendingCount()) === 0) await leaving.clear();
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
}

export function deleteAccount(): Promise<Result> {
  return attempt(async () => {
    if (!supabase) return { ok: false, error: 'Accounts are not set up.' };
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return { ok: false, error: friendlyError(error) };
    const leaving = storage;
    await leave();
    await leaving?.clear();
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return { ok: true };
  });
}

/** Adds matches saved on this device before logging in. */
export async function importDeviceMatches(): Promise<void> {
  if (!storage) return;
  await appStore.getState().flush();
  await importGuestData(AsyncStorage, storage);
  await appStore.getState().reload();
}
