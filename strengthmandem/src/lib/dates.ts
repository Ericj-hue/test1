export const DAY_MS = 86_400_000;

export function daysBetween(a: string | number | Date, b: string | number | Date): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / DAY_MS;
}

/** Monday 00:00 (local) of the week containing the date, as yyyy-mm-dd. */
export function weekStart(date: string | Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return isoDay(d);
}

export function isoDay(date: Date | string = new Date()): string {
  const d = new Date(date);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function formatDate(date: string | Date, style: 'short' | 'long' = 'short'): string {
  const d = new Date(date);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const base = `${d.getDate()} ${months[d.getMonth()]}`;
  return style === 'long' ? `${base} ${d.getFullYear()}` : base;
}

export function relativeDay(date: string): string {
  const days = Math.floor(daysBetween(isoDay(date), isoDay(new Date())));
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return formatDate(date, 'long');
}
