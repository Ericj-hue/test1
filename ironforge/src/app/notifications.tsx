import { useState } from 'react';
import { View } from 'react-native';

import { Btn, Field, Head, List, Note, Row, Screen, T, ToggleRow } from '@/components/ui';
import { DAYS, niceDate, NOTIFY, weekdayOf } from '@/engine';
import { askPermission, plannedReminders, remindersSupported, syncReminders } from '@/services/notify';
import { setPrefs, useDb, usePrefs } from '@/store';
import { c } from '@/theme';

const PHONE = new Set(['workout', 'rest', 'bodyweight', 'recovery', 'meet', 'weekly', 'monthly']);

export default function Notifications() {
  const p = usePrefs();
  useDb();
  const [time, setTime] = useState(p.notifyTime);
  const [denied, setDenied] = useState(false);
  const ok = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const set = async (id: string, v: boolean) => {
    setPrefs({ notify: { ...p.notify, [id]: v } });
    if (v && PHONE.has(id) && remindersSupported) setDenied(!(await askPermission()));
    void syncReminders();
  };
  const all = (v: boolean) => {
    setPrefs({ notify: Object.fromEntries(NOTIFY.map((n) => [n.id, v])) });
    void syncReminders();
  };
  const plan = plannedReminders().slice(0, 12);
  const row = (n: (typeof NOTIFY)[number], i: number, a: unknown[]) => <ToggleRow key={n.id} title={n.label} sub={n.text} value={p.notify[n.id] !== false} onChange={(v) => void set(n.id, v)} last={i === a.length - 1} />;
  return (
    <Screen title="Notifications" sub="All optional. Never about missed days." narrow tint={c.orange}>
      {!remindersSupported ? <Note title="In a browser">Browsers cannot deliver reminders while the app is closed. Reminders work in the iPhone and Android app; the list below shows what they would be.</Note> : denied ? <Note tone="warn" title="Notifications are blocked">Allow them for IRONFORGE in your phone settings to receive reminders.</Note> : null}
      <View><Head>Reminders on your phone</Head><List>{NOTIFY.filter((n) => PHONE.has(n.id)).map(row)}</List></View>
      <Field label="Training reminder time" value={time} onChange={(t) => { setTime(t); if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) { setPrefs({ notifyTime: t }); void syncReminders(); } }} error={ok ? null : 'Use 24-hour time, such as 17:30.'} />
      <View><Head>In the app</Head><List>{NOTIFY.filter((n) => !PHONE.has(n.id)).map(row)}</List></View>
      <View style={{ flexDirection: 'row', gap: 10 }}><Btn small kind="ghost" title="Turn all off" onPress={() => all(false)} /><Btn small kind="ghost" title="Turn all on" onPress={() => all(true)} /></View>
      <View><Head sub="Exactly what will be sent">Coming up</Head><List>{plan.length ? plan.map((x, i) => <Row key={x.id} title={x.title} sub={x.body} right={<T k="label">{DAYS[weekdayOf(x.at)]} {niceDate(x.at)}, {x.at.toTimeString().slice(0, 5)}</T>} last={i === plan.length - 1} />) : <View style={{ padding: 16 }}><T k="small">Nothing scheduled.</T></View>}</List></View>
    </Screen>
  );
}
