/**
 * Training reminders: weekly local notifications scheduled on the device.
 * Nothing is sent from a server and no push token is requested.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

export interface ReminderSettings {
  enabled: boolean;
  /** 1 = Sunday … 7 = Saturday (the platform's weekday numbering). */
  weekdays: number[];
  hour: number;
  minute: number;
}

export const DEFAULT_REMINDERS: ReminderSettings = { enabled: false, weekdays: [2, 4, 6], hour: 17, minute: 30 };

export const WEEKDAYS = [
  { value: 2, label: 'Mon' },
  { value: 3, label: 'Tue' },
  { value: 4, label: 'Wed' },
  { value: 5, label: 'Thu' },
  { value: 6, label: 'Fri' },
  { value: 7, label: 'Sat' },
  { value: 1, label: 'Sun' },
];

export const remindersSupported = Platform.OS !== 'web';

const CHANNEL = 'training-reminders';

if (remindersSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** Ask for permission. Returns true when notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  if (!remindersSupported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Training reminders', importance: AndroidImportance.DEFAULT });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Replace all scheduled reminders with the given settings. */
export async function applyReminders(r: ReminderSettings): Promise<number> {
  if (!remindersSupported) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!r.enabled || !r.weekdays.length) return 0;
  for (const weekday of r.weekdays) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Training today', body: 'Log your session or record a set to analyse.', data: { url: '/session/new' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour: r.hour, minute: r.minute, channelId: Platform.OS === 'android' ? CHANNEL : undefined },
    });
  }
  return r.weekdays.length;
}

/** Open the screen a tapped reminder points to (the session logger). */
export function useReminderTaps(open: (url: string) => void): void {
  useEffect(() => {
    if (!remindersSupported) return;
    const go = (n: Notifications.Notification) => {
      const url = n.request.content.data?.url;
      if (typeof url === 'string') {
        open(url);
        Notifications.clearLastNotificationResponse();
      }
    };
    const last = Notifications.getLastNotificationResponse();
    if (last?.notification) go(last.notification);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => go(r.notification));
    return () => sub.remove();
  }, [open]);
}
