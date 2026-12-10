/** Optional reminders, scheduled on the device. At most a few a day, never guilt-inducing. */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { addDays, countdown, schedule, weekdayOf, ymd } from '@/engine';
import { get } from '@/store';

type Api = typeof import('expo-notifications');
let api: Api | null | undefined;
/** Loaded on phones only. Browsers cannot schedule notifications for later. */
async function load(): Promise<Api | null> {
  if (api !== undefined) return api;
  if (Platform.OS === 'web' || (Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient)) return (api = null);
  try {
    api = await import('expo-notifications');
    api.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    if (Platform.OS === 'android') await api.setNotificationChannelAsync('training', { name: 'Training', importance: api.AndroidImportance.DEFAULT });
  } catch {
    api = null;
  }
  return api;
}
export const remindersSupported = Platform.OS !== 'web';

export async function askPermission(): Promise<boolean> {
  const n = await load();
  if (!n) return false;
  try {
    const p = await n.getPermissionsAsync();
    return p.granted || (await n.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export interface Planned { id: string; at: Date; title: string; body: string; url: string }
/** The next two weeks of reminders. Exported so the settings screen can show exactly what will be sent. */
export function plannedReminders(now = Date.now()): Planned[] {
  const { db, space } = get();
  if (space === 'demo') return [];
  const pr = db.prefs.me;
  const [h, m] = pr.notifyTime.split(':').map(Number);
  const today = ymd(now);
  const at = (date: string, hh: number, mm: number) => new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`);
  const out: Planned[] = [];
  const p = Object.values(db.programs).find((x) => x.active);
  const plan = schedule(p, Object.values(db.workouts), today, 14);
  for (let i = 0; i < 14; i++) {
    const date = addDays(today, i);
    const s = plan.find((x) => x.date === date && !x.done);
    const day = s ? true : !p && db.profile.me.days.includes(weekdayOf(date));
    if (pr.notify.workout && day) out.push({ id: `w${date}`, at: at(date, h, m), title: s ? s.day.name : 'Training day', body: 'Your session is ready when you are.', url: '/train' });
    if (pr.notify.rest && !day) out.push({ id: `r${date}`, at: at(date, h, m), title: 'Rest day', body: 'Recovery is part of the plan today.', url: '/recovery' });
    if (pr.notify.bodyweight) out.push({ id: `b${date}`, at: at(date, 7, 30), title: 'Morning weigh-in', body: 'Log your bodyweight if it suits you today.', url: '/bodyweight' });
    if (pr.notify.recovery) out.push({ id: `c${date}`, at: at(date, 20, 30), title: 'Recovery check-in', body: 'Thirty seconds: sleep, soreness, energy.', url: '/recovery' });
    if (pr.notify.weekly && weekdayOf(date) === 0) out.push({ id: `k${date}`, at: at(date, 8, 30), title: 'Weekly report', body: 'Last week is ready to review.', url: '/reports' });
    if (pr.notify.monthly && date.endsWith('-01')) out.push({ id: `m${date}`, at: at(date, 8, 30), title: 'Monthly report', body: 'Last month is ready to review.', url: '/reports' });
    if (pr.notify.meet) for (const c of Object.values(db.competitions)) if (c.status === 'planned' && [30, 14, 7, 1].includes(countdown(c, date))) out.push({ id: `x${c.id}${date}`, at: at(date, 9, 0), title: c.name, body: `${countdown(c, date)} day${countdown(c, date) === 1 ? '' : 's'} to go.`, url: `/competition/${c.id}` });
  }
  return out.filter((x) => x.at.getTime() > now).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 50);
}

export async function syncReminders(): Promise<void> {
  const n = await load();
  if (!n) return;
  try {
    if (!(await n.getPermissionsAsync()).granted) return;
    await n.cancelAllScheduledNotificationsAsync();
    for (const x of plannedReminders()) await n.scheduleNotificationAsync({ identifier: x.id, content: { title: x.title, body: x.body, data: { url: x.url } }, trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: x.at, channelId: 'training' } });
  } catch {
    // Reminders are optional.
  }
}

/** Opens the screen a tapped reminder points to, including the one that launched the app. Returns a stop function. */
export function onReminderTap(open: (url: string) => void): () => void {
  let stop = () => {};
  let on = true;
  const seen = new Set<string>();
  const handle = (r: import('expo-notifications').NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    const id = r?.notification.request.identifier ?? '';
    if (!on || typeof url !== 'string' || !url.startsWith('/') || seen.has(id)) return;
    seen.add(id);
    open(url);
  };
  void load().then((n) => {
    if (!n || !on) return;
    try {
      handle(n.getLastNotificationResponse());
      // Kept for the whole app process otherwise, so a later subscription would open it again.
      n.clearLastNotificationResponse();
      const s = n.addNotificationResponseReceivedListener(handle);
      stop = () => s.remove();
    } catch {
      // Reminders are optional.
    }
  });
  return () => {
    on = false;
    stop();
  };
}
