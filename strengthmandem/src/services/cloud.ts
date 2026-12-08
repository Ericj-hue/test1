/**
 * Optional accounts and cloud backup (Supabase).
 *
 * Off unless EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY are set.
 * The key is the project's publishable (anon) key, which is designed to ship in
 * apps: access is enforced by row-level security in
 * supabase/migrations/*_cloud_backup.sql. Never put a service-role key here.
 *
 * Backups contain logs and measurements only. Videos stay on the device.
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { exportableData, useStore, type AppData } from '@/store';

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;

export const cloudConfigured = Boolean(URL_ && KEY);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!cloudConfigured) throw new Error('Cloud backup is not configured for this build.');
  if (!client) {
    client = createClient(URL_!, KEY!, {
      auth: {
        // On the web supabase-js uses localStorage itself.
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    if (Platform.OS !== 'web') {
      // Refresh tokens only while the app is in the foreground.
      AppState.addEventListener('change', (state) => {
        if (state === 'active') void client!.auth.startAutoRefresh();
        else void client!.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}

/** Current session, kept up to date. Undefined while loading. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(cloudConfigured ? undefined : null);
  useEffect(() => {
    if (!cloudConfigured) return;
    const sb = supabase();
    void sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Returns true when the account still needs email confirmation. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await supabase().auth.signUp({ email: email.trim(), password });
  if (error) throw error;
  return !data.session;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase().auth.signOut();
  if (error) throw error;
}

/** Permanently delete the account, its backup and any coach grants. */
export async function deleteAccount(): Promise<void> {
  const sb = supabase();
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw error;
  await sb.auth.signOut({ scope: 'local' });
}

export interface BackupInfo {
  updatedAt: string;
  sessions: number;
  analyses: number;
}

async function userId(): Promise<string> {
  const { data } = await supabase().auth.getUser();
  if (!data.user) throw new Error('Sign in first.');
  return data.user.id;
}

export async function uploadBackup(data: AppData, appVersion?: string): Promise<BackupInfo> {
  const user_id = await userId();
  const updated_at = new Date().toISOString();
  const { error } = await supabase().from('athlete_backups').upsert({ user_id, data, app_version: appVersion ?? null, updated_at });
  if (error) throw error;
  return { updatedAt: updated_at, sessions: data.sessions.length, analyses: data.analyses.length };
}

export async function backupInfo(): Promise<BackupInfo | null> {
  const user_id = await userId();
  const { data, error } = await supabase().from('athlete_backups').select('updated_at, data').eq('user_id', user_id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const d = data.data as AppData;
  return { updatedAt: data.updated_at as string, sessions: d.sessions?.length ?? 0, analyses: d.analyses?.length ?? 0 };
}

export async function downloadBackup(): Promise<AppData | null> {
  const user_id = await userId();
  const { data, error } = await supabase().from('athlete_backups').select('data').eq('user_id', user_id).maybeSingle();
  if (error) throw error;
  return (data?.data as AppData | undefined) ?? null;
}

export async function deleteBackup(): Promise<void> {
  const user_id = await userId();
  const { error } = await supabase().from('athlete_backups').delete().eq('user_id', user_id);
  if (error) throw error;
}

/**
 * While signed in with automatic backup on, upload a snapshot a few seconds
 * after local data changes. Local data always stays the source of truth.
 */
export function useAutoBackup(enabled: boolean, onDone: (info: BackupInfo | Error) => void): void {
  const session = useSession();
  const signedIn = Boolean(session);
  useEffect(() => {
    if (!enabled || !signedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.sessions === prev.sessions && s.analyses === prev.analyses && s.experiments === prev.experiments && s.recovery === prev.recovery && s.programs === prev.programs && s.profile === prev.profile && s.customExercises === prev.customExercises && s.bodyweightLog === prev.bodyweightLog) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        uploadBackup(exportableData()).then(onDone, (e: unknown) => onDone(e instanceof Error ? e : new Error(String(e))));
      }, 8000);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [enabled, signedIn, onDone]);
}
