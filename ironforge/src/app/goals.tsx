import { useState } from 'react';
import { View } from 'react-native';

import { NumField } from '@/components/ProfileForm';
import { Bar, Btn, Chips, confirm, Empty, Field, Head, Panel, Screen, Sheet, T, toast } from '@/components/ui';
import { ago, bwStats, byLift, countdown, fmt, forecast, fromKg, LIFT_SHORT, LIFTS, makeId, toKg, validYmd, ymd, type Goal } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { bodyweightNow, doneWorkouts, notice } from '@/store/actions';
import { c, LIFT_COLOR } from '@/theme';

export default function Goals() {
  const d = useData();
  const u = useUnit();
  const [edit, setEdit] = useState<Goal | null>(null);
  const all = Object.values(d.db.goals);
  const bw = bodyweightNow(d.db) ?? 0;
  const value = (g: Goal): number | null => (g.kind === 'total' ? d.records.total : g.kind === 'lift' && g.lift ? (d.records.best[g.lift]?.kg ?? 0) : g.kind === 'relative' ? (bw ? d.records.total / bw : 0) : g.kind === 'sessions' ? doneWorkouts(d.db).length : g.kind === 'bodyweight' ? (bwStats(Object.values(d.db.bodyweight), d.now).weekAvg ?? bw) : null);
  const show = (g: Goal, v: number) => (g.kind === 'relative' ? `${v.toFixed(2)}x` : g.kind === 'sessions' ? String(Math.round(v)) : fmt(v, u));
  const open = all.filter((g) => !g.doneAt);
  const done = all.filter((g) => g.doneAt);
  const outlook = (g: Goal) => {
    if (g.kind !== 'lift' || !g.lift || !g.target) return null;
    const f = forecast(d.sets.filter(byLift(d.ex, g.lift, true)), 4, d.now);
    if (!f) return 'Needs six sessions over four weeks for an outlook.';
    const now = f.points[0].y;
    if (g.target <= now) return `Your estimate is about ${fmt(Math.round(now * 2) / 2, u)} already. A planned test would settle it.`;
    if (f.perWeek < 0.05) return 'The trend is flat right now, so there is no date to give.';
    const w = (g.target - now) / f.perWeek;
    return w > 52 ? 'More than a year at the current trend. A nearer goal may help.' : `About ${Math.round(w * 0.8)} to ${Math.round(w * 1.6)} weeks if the trend held. Not a promise.`;
  };
  return (
    <Screen title="Goals" narrow tint={c.orange} right={<Btn small icon="plus" title="New" onPress={() => setEdit({ id: makeId(), modifiedAt: 0, kind: 'total', title: '' })} />}>
      {open.length ? open.map((g) => {
        const v = value(g);
        const frac = v !== null && g.target ? (g.kind === 'bodyweight' ? 1 - Math.min(1, Math.abs(v - g.target) / Math.max(1, g.target * 0.1)) : v / g.target) : 0;
        const met = v !== null && g.target !== undefined && (g.kind === 'bodyweight' ? Math.abs(v - g.target) < 0.3 : v >= g.target);
        const col = g.lift ? LIFT_COLOR[g.lift] : c.orange;
        return (
          <Panel key={g.id} accent={col} onPress={() => setEdit(g)} label={g.title} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><T k="h3" style={{ flex: 1 }}>{g.title}</T>{g.due ? <T k="label">{countdown({ date: g.due }, ymd(d.now)) >= 0 ? `${countdown({ date: g.due }, ymd(d.now))} days left` : 'Past its date'}</T> : null}</View>
            {g.target && v !== null ? <><Bar value={frac} color={met ? c.good : col} height={7} /><T k="small">{show(g, v)} of {show(g, g.target)}</T></> : null}
            {outlook(g) ? <T k="label">{outlook(g)}</T> : null}
            {met || g.kind === 'custom' ? <Btn small title="Mark as reached" icon="check" onPress={() => { get().patch('goals', g.id, { doneAt: ymd(Date.now()) }); notice('challenge', 'Goal reached', g.title, '/goals'); toast('Goal reached'); }} style={{ alignSelf: 'flex-start' }} /> : null}
          </Panel>
        );
      }) : <Empty icon="target" title="No goals yet" text="Pick a lift, a total, a bodyweight or anything you like." action="Add a goal" onPress={() => setEdit({ id: makeId(), modifiedAt: 0, kind: 'total', title: '' })} />}
      {done.length ? <View><Head>Reached</Head>{done.map((g) => <Panel key={g.id} onPress={() => setEdit(g)} label={g.title}><T k="strong">{g.title}</T><T k="label">{ago(g.doneAt!)}</T></Panel>)}</View> : null}
      {edit ? <EditGoal g={edit} isNew={!d.db.goals[edit.id]} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}
function EditGoal({ g, isNew, onClose }: { g: Goal; isNew: boolean; onClose: () => void }) {
  const u = useUnit();
  const autoFor = (y: Goal) => (y.target ? { total: `Total ${fmt(y.target, u)}`, lift: `${y.lift ? LIFT_SHORT[y.lift] : 'Lift'} ${fmt(y.target, u)}`, bodyweight: `Bodyweight ${fmt(y.target, u)}`, relative: `Total ${y.target}x bodyweight`, sessions: `${y.target} sessions`, custom: '' }[y.kind] : '');
  const [x, setX] = useState(() => (g.title && g.title === autoFor(g) ? { ...g, title: '' } : g));
  const weight = x.kind === 'total' || x.kind === 'lift' || x.kind === 'bodyweight';
  const auto = autoFor(x);
  const save = () => {
    if (x.kind !== 'custom' && !x.target) return toast('Enter a target', 'bad');
    if (x.kind === 'lift' && !x.lift) return toast('Choose a lift', 'bad');
    if (x.due && !validYmd(x.due)) return toast('Enter the date as YYYY-MM-DD', 'bad');
    const title = x.title.trim() || auto;
    if (!title) return toast('Give the goal a name', 'bad');
    get().put('goals', { ...x, title, due: x.due || undefined });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={isNew ? 'New goal' : 'Edit goal'} footer={<View style={{ flexDirection: 'row', gap: 10 }}>{isNew ? null : <Btn title="Delete" kind="danger" style={{ flex: 1 }} onPress={() => void confirm('Delete goal?', undefined, 'Delete', true).then((y) => { if (y) { get().remove('goals', x.id); onClose(); } })} />}<Btn title="Save" style={{ flex: 2 }} onPress={save} /></View>}>
      <Chips options={[{ v: 'total', label: 'Total' }, { v: 'lift', label: 'One lift' }, { v: 'relative', label: 'Relative strength' }, { v: 'bodyweight', label: 'Bodyweight' }, { v: 'sessions', label: 'Sessions' }, { v: 'custom', label: 'My own' }]} value={x.kind} onChange={(kind) => setX({ ...x, kind, target: undefined })} />
      {x.kind === 'lift' ? <Chips options={LIFTS.map((v) => ({ v, label: LIFT_SHORT[v] }))} value={x.lift} onChange={(lift) => setX({ ...x, lift })} /> : null}
      {x.kind !== 'custom' ? <NumField key={x.kind} label="Target" suffix={weight ? u : x.kind === 'relative' ? 'x bodyweight' : 'sessions'} value={x.target ? (weight ? fromKg(x.target, u) : x.target) : undefined} lo={1} hi={weight ? 3000 : x.kind === 'relative' ? 15 : 5000} onChange={(n) => setX({ ...x, target: n ? (weight ? toKg(n, u) : n) : undefined })} /> : null}
      <Field label="Name" value={x.title} onChange={(title) => setX({ ...x, title })} placeholder={auto || 'What do you want to do?'} max={60} />
      <Field label="By (optional)" value={x.due ?? ''} onChange={(due) => setX({ ...x, due })} placeholder="2027-06-01" />
    </Sheet>
  );
}
