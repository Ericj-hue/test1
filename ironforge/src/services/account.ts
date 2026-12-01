/**
 * Accounts and the online service. Both values below are public by design: row-level security in
 * supabase/schema.sql protects the data. Without them the app works fully on the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { appStore, get } from '@/store';
import type { Remote, RemoteRow } from '@/store/core';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client: SupabaseClient | null =
  url && key
    ? createClient(url, key, { auth: { ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}), autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' } })
    : null;

interface Account { user: { id: string; email: string } | null; online: boolean }
export const useAccount = create<Account>(() => ({ user: null, online: true }));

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

let timer: ReturnType<typeof setTimeout> | undefined;
export async function syncNow(): Promise<void> {
  const { user } = useAccount.getState();
  if (!client || !user || get().space !== user.id) return;
  await get().sync(remote(user.id));
  useAccount.setState({ online: !/connection|fetch|network/i.test(get().syncError ?? '') });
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
  const { error } = await client.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(friendly(error));
}
async function enter(id: string, email: string): Promise<void> {
  useAccount.setState({ user: { id, email } });
  if (get().space !== id) {
    const guestDone = get().space === 'guest' && get().db.profile.me.onboarded;
    await get().openSpace(id);
    await syncNow();
    if (guestDone) {
      await get().adoptGuest();
      await syncNow();
    }
  } else void syncNow();
}
export async function signOut(): Promise<void> {
  await syncNow();
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => {});
  useAccount.setState({ user: null });
  await get().openSpace('guest');
}
export async function deleteAccount(): Promise<void> {
  await rpc('delete_my_account');
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => {});
  await get().wipe();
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
      if (get().space === 'guest' && !get().db.profile.me.onboarded) void enter(u.id, u.email ?? '');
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
  const poll = setInterval(() => get().pending > 0 && void syncNow(), 45000);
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
