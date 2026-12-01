/**
 * Connection to the online account service. Both values are public by design:
 * the row-level security rules in supabase/schema.sql are what protect the data.
 * Without them the app runs without accounts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Remote, RemoteRecord } from '@/store/sync';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;

if (supabase && Platform.OS !== 'web') {
  const client = supabase;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void client.auth.startAutoRefresh();
    else void client.auth.stopAutoRefresh();
  });
}

const PAGE = 500;

export function createRemote(client: SupabaseClient, userId: string): Remote {
  /** Never send one account's matches with another account's login. */
  async function checkUser(): Promise<void> {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id !== userId) throw new Error('Not signed in.');
  }

  return {
    async pull(since) {
      await checkUser();
      const rows: RemoteRecord[] = [];
      for (let from = 0; ; from += PAGE) {
        let query = client.from('records').select('key,value,modified_at,updated_at').eq('user_id', userId);
        if (since) query = query.gte('updated_at', since);
        const { data, error } = await query.order('updated_at').order('key').range(from, from + PAGE - 1);
        if (error) throw error;
        rows.push(...(data as RemoteRecord[]));
        if (data.length < PAGE) return rows;
      }
    },
    async push(records) {
      await checkUser();
      const { error } = await client
        .from('records')
        .upsert(records.map((record) => ({ ...record, user_id: userId })), { onConflict: 'user_id,key' });
      if (error) throw error;
    },
  };
}
