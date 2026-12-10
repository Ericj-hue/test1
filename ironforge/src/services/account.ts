/**
 * Accounts and the online service. Both values below are public by design: row-level security in
 * supabase/schema.sql protects the data. Without them the app works fully on the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { dropVideo } from '@/services/media';
import { appStore, get } from '@/store';
import type { Remote, RemoteRow } from '@/store/core';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client: SupabaseClient | null =
  url && key
    ? createClient(url, key, { auth: { ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}), autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' } })
    : null;

interface Account { user: { id: string; email: string } | null; online: boolean; /** Privacy changes not yet applied online. */ privacyPending: boolean }
export const useAccount = create<Account>(() => ({ user: null, online: true, privacyPending: false }));

const FRIENDLY: [RegExp, string][] = [
  [/invalid login/i, 'That email and password do not match.'],
  [/already registered/i, 'There is already an account with that email. Try logging in.'],
  [/fetch|network|timeout/i, 'No connection. Your training is still saved on this device.'],
  [/rate limit|too many/i, 'Too many tries. Wait a minute and try again.'],
  [/not confirmed/i, 'Confirm your email first: open the link we sent you.'],
];
export function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  return FRIENDLY.find(([r]) => r.test(m))?.[1] ?? m;
}

export async function rpc<T>(name: string, args: object = {}): Promise<T> {
  if (!client) throw new Error('Online features are not set up in this build.');
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(friendly(error));
  return data as T;
}

function remote(userId: string): Remote {
  const check = async () => {
    const { data } = await client!.auth.getSession();
    // Never send one person's training with another person's login.
    if (data.session?.user.id !== userId) throw new Error('Please sign in again.');
  };
  return {
    async pull(since) {
      await check();
      const out: RemoteRow[] = [];
      let from = since;
      for (;;) {
        const page = await rpc<RemoteRow[]>('sync_pull', { since: from, lim: 500 });
        out.push(...page.map((r) => ({ ...r, modified_at: Number(r.modified_at) })));
        if (page.length < 500) return out;
        from = page[page.length - 1].updated_at;
      }
    },
    async push(rows) {
      await check();
      await rpc('sync_push', { rows });
    },
  };
}

/** The community profile with exactly what the privacy switches allow. */
export function socialPayload(handle: string) {
  const me = get().db.profile.me;
  const v = get().db.prefs.me.privacy;
  return { handle, name: (me.name || handle).slice(0, 40), country: me.country, sex: me.sex, birth_year: me.birthYear, weight_class: me.weightClass, equipment: me.equipment, experience: me.experience, federation: me.federation, visibility: v.profile, leaderboard: v.leaderboard, share_bodyweight: v.shareBodyweight, share_prs: v.sharePrs, share_workouts: v.shareWorkouts };
}
const privacyKey = (id: string) => `ironforge/_privacy_dirty/${id}`;
let privacyChain: Promise<boolean> = Promise.resolve(true);
/** Sends the current privacy settings, one request at a time, and keeps retrying later until it works. */
export function pushPrivacy(): Promise<boolean> {
  const run = privacyChain.then(async () => {
    const { user } = useAccount.getState();
    if (!client || !user) return false;
    // Same guard as sync: never write this space's profile under another login.
    const { data: s } = await client.auth.getSession();
    if (s.session?.user.id !== user.id || get().space !== user.id) return false;
    const stamp = await AsyncStorage.getItem(privacyKey(user.id));
    if (!stamp) return true;
    try {
      const m = await rpc<{ handle: string } | null>('social_me');
      if (m) await rpc('social_save', { p: socialPayload(m.handle) });
      if ((await AsyncStorage.getItem(privacyKey(user.id))) === stamp) await AsyncStorage.removeItem(privacyKey(user.id));
      if (useAccount.getState().user?.id === user.id) useAccount.setState({ privacyPending: false });
      return true;
    } catch {
      return false;
    }
  });
  privacyChain = run.catch(() => false);
  return run;
}
/** Call after changing privacy settings while signed in. */
export async function markPrivacy(): Promise<boolean> {
  const { user } = useAccount.getState();
  if (!user) return true;
  useAccount.setState({ privacyPending: true });
  await AsyncStorage.setItem(privacyKey(user.id), String(Date.now()));
  return pushPrivacy();
}
async function checkPrivacy() {
  const { user } = useAccount.getState();
  if (!user) return;
  if (await AsyncStorage.getItem(privacyKey(user.id))) {
    useAccount.setState({ privacyPending: true });
    void pushPrivacy();
  } else useAccount.setState({ privacyPending: false });
}

let timer: ReturnType<typeof setTimeout> | undefined;
export async function syncNow(): Promise<void> {
  const { user } = useAccount.getState();
  if (!client || !user || get().space !== user.id) return;
  await get().sync(remote(user.id));
  useAccount.setState({ online: !/connection|fetch|network/i.test(get().syncError ?? '') });
  void checkPrivacy();
}
function later(ms = 2500) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

export async function signUp(email: string, password: string): Promise<'in' | 'confirm'> {
  if (!client) throw new Error('Online accounts are not set up in this build.');
  const { data, error } = await client.auth.signUp({ email: email.trim(), password });
  if (error) throw new Error(friendly(error));
  if (!data.session) return 'confirm';
  await enter(data.session.user.id, data.session.user.email ?? email);
  return 'in';
}
export async function signIn(email: string, password: string): Promise<void> {
  if (!client) throw new Error('Online accounts are not set up in this build.');
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendly(error));
  await enter(data.user.id, data.user.email ?? email);
}
export async function resetPassword(email: string): Promise<void> {
  if (!client) throw new Error('Online accounts are not set up in this build.');
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('/reset') });
  if (error) throw new Error(friendly(error));
}
/** Opens the session carried by a password reset link. Returns false if the link holds none. */
export async function openResetLink(link: string | null): Promise<boolean> {
  if (!client) return false;
  if (link) {
    const q = new URLSearchParams(link.replace(/^[^?#]*[?#]?/, '').replace('#', '&'));
    const code = q.get('code');
    const access = q.get('access_token');
    const refresh = q.get('refresh_token');
    if (q.get('error_description')) throw new Error('That reset link has expired. Ask for a new one.');
    if (code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) throw new Error(friendly(error));
    } else if (access && refresh) {
      const { error } = await client.auth.setSession({ access_token: access, refresh_token: refresh });
      if (error) throw new Error(friendly(error));
    }
  }
  const { data } = await client.auth.getSession();
  return !!data.session;
}
export async function setNewPassword(password: string): Promise<void> {
  if (!client) throw new Error('Online accounts are not set up in this build.');
  const { data, error } = await client.auth.updateUser({ password });
  if (error) throw new Error(friendly(error));
  await enter(data.user.id, data.user.email ?? '');
}
async function enter(id: string, email: string): Promise<void> {
  useAccount.setState({ user: { id, email } });
  if (get().space !== id) {
    const guestDone = get().space === 'guest' && get().db.profile.me.onboarded;
    await get().openSpace(id);
    await get().idle();
    await syncNow();
    // Without a first download a returning account would look empty and be overwritten by onboarding.
    if (get().lastSync === null) {
      const why = get().syncError;
      await get().openSpace('guest');
      // A login left behind would show as signed in while training went to the guest space.
      await client!.auth.signOut({ scope: 'local' }).catch(() => {});
      useAccount.setState({ user: null });
      throw new Error(`Could not load your account. ${why ? friendly(new Error(why)) : 'Try again.'}`);
    }
    if (guestDone) {
      await get().adoptGuest();
      await syncNow();
    }
  } else void syncNow();
}
export async function signOut(): Promise<void> {
  await get().idle();
  await syncNow();
  await get().idle();
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => {});
  useAccount.setState({ user: null });
  await get().openSpace('guest');
}
/** Ends the session on this device without another sync, e.g. after erasing the account's copy here. */
export async function leaveDevice(): Promise<void> {
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => {});
  useAccount.setState({ user: null });
}
export async function deleteAccount(): Promise<void> {
  const { user } = useAccount.getState();
  if (!client || !user) throw new Error('Sign in again to delete your account.');
  // Stored videos are not removed with the account, so delete them first.
  const box = client.storage.from('videos');
  for (;;) {
    const { data, error } = await box.list(user.id, { limit: 100 });
    if (error) throw new Error(friendly(error));
    if (!data?.length) break;
    const { error: e } = await box.remove(data.map((f) => `${user.id}/${f.name}`));
    if (e) throw new Error(friendly(e));
    if (data.length < 100) break;
  }
  await rpc('delete_my_account');
  await client.auth.signOut({ scope: 'local' }).catch(() => {});
  const mine = get().space === user.id ? Object.values(get().db.videos) : [];
  await Promise.all(mine.map((v) => dropVideo(v.uri).catch(() => {})));
  await get().wipe(user.id);
  if (get().space === user.id) await get().openSpace('guest');
  useAccount.setState({ user: null });
}

/** Called once at launch. */
export function startAccount(): () => void {
  if (!client) return () => {};
  const supa = client;
  void supa.auth.getSession().then(({ data }) => {
    const u = data.session?.user;
    if (u) {
      useAccount.setState({ user: { id: u.id, email: u.email ?? '' } });
      if (get().space === 'guest' && !get().db.profile.me.onboarded) enter(u.id, u.email ?? '').catch(() => {});
      else void syncNow();
    }
  });
  const { data: sub } = supa.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') useAccount.setState({ user: null });
  });
  const un = appStore.subscribe((s, p) => {
    if (s.pending > p.pending) later();
  });
  const app = AppState.addEventListener('change', (st) => {
    if (st === 'active') {
      if (Platform.OS !== 'web') void supa.auth.startAutoRefresh();
      void syncNow();
    } else if (Platform.OS !== 'web') void supa.auth.stopAutoRefresh();
  });
  const back = () => void syncNow();
  if (Platform.OS === 'web') window.addEventListener('online', back);
  const poll = setInterval(() => (get().pending > 0 || useAccount.getState().privacyPending) && void syncNow(), 45000);
  return () => {
    sub.subscription.unsubscribe();
    un();
    app.remove();
    clearInterval(poll);
    if (Platform.OS === 'web') window.removeEventListener('online', back);
  };
}

/** Asks the server-side Claude coach. Throws a message that can be shown. */
export async function askCloud(question: string, context: unknown, history: { role: string; content: string }[]): Promise<string> {
  if (!client || !useAccount.getState().user) throw new Error('Sign in to use the cloud coach.');
  const { data, error } = await client.functions.invoke('coach', { body: { question, context, history } });
  if (error) {
    const res = (error as { context?: Response }).context;
    const body = res && typeof res.json === 'function' ? ((await res.json().catch(() => null)) as { error?: string } | null) : null;
    throw new Error(body?.error ?? friendly(error));
  }
  return (data as { text: string }).text;
}
