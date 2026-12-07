/** Web build: browsers get no training reminders (no expo-notifications import, so no runtime warnings). */
export interface ReminderSettings {
  enabled: boolean;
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

export const remindersSupported = false;

export async function ensurePermission(): Promise<boolean> {
  return false;
}

export async function applyReminders(_r: ReminderSettings): Promise<number> {
  return 0;
}

export function useReminderTaps(_open: (url: string) => void): void {}
