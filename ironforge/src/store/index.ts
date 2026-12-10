import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from 'zustand';

import { coachData, type CoachData, type Db } from '@/engine';
import { createAppStore, type KeyValue, type State } from './core';

export const appStore = createAppStore(AsyncStorage as unknown as KeyValue);
export const useApp = <T,>(f: (s: State) => T): T => useStore(appStore, f);
export const get = () => appStore.getState();

let cache: { parts: unknown[]; day: string; data: CoachData } | null = null;
/** Everything worked out from the log. Recomputed only when the log itself changes. */
export function derive(db: Db): CoachData {
  const parts = [db.workouts, db.competitions, db.profile, db.prefs, db.exercises, db.bodyweight, db.recovery, db.programs];
  const day = new Date().toDateString();
  if (!cache || cache.day !== day || parts.some((p, i) => p !== cache!.parts[i])) cache = { parts, day, data: coachData(db) };
  if (cache.data.db !== db) cache.data = { ...cache.data, db };
  return cache.data;
}
export const useDb = () => useApp((s) => s.db);
export const useData = () => derive(useDb());
export const usePrefs = () => useApp((s) => s.db.prefs.me);
export const useProfile = () => useApp((s) => s.db.profile.me);
export const useUnit = () => useApp((s) => s.db.prefs.me.unit);
export const setPrefs = (p: Partial<Db['prefs'][string]>) => get().patch('prefs', 'me', p);
export const setProfile = (p: Partial<Db['profile'][string]>) => get().patch('profile', 'me', p);
