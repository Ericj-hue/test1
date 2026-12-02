import { useState } from 'react';
import { View } from 'react-native';

import { LineChart } from '@/components/charts';
import { Btn, confirm, Empty, Field, go, Grid, Head, IconBtn, List, Note, Panel, parseNum, Row, Screen, T, toast } from '@/components/ui';
import { bwStats, FEDERATIONS, fmt, fromKg, fromYmd, makeId, niceDate, r1, toKg, toLimit, validYmd, weeklyBw, weightClass, ymd, nowMs } from '@/engine';
import { get, setProfile, useData, useProfile, useUnit } from '@/store';
import { giveXp, logDone } from '@/store/actions';
import { c } from '@/theme';

export default function BodyweightScreen() {
  const d = useData();
  const u = useUnit();
  const me = useProfile();
  const list = Object.values(d.db.bodyweight).sort((a, b) => b.date.localeCompare(a.date));
  const s = bwStats(list, d.now);
  const [kg, setKg] = useState('');
  const [date, setDate] = useState(ymd(d.now));
  const [err, setErr] = useState<string | null>(null);
  const goal = Object.values(d.db.goals).find((g) => g.kind === 'bodyweight' && !g.doneAt);
  const save = () => {
    const n = parseNum(kg);
    const v = n === undefined ? undefined : toKg(n, u);
    if (v === undefined || v < 30 || v > 300) return setErr(`Enter a weight from ${fmt(30, u)} to ${fmt(300, u)}.`);
    if (!validYmd(date) || date > ymd(nowMs())) return setErr('Enter a date up to today.');
    const prev = list.find((x) => x.date !== date);
    if (prev && Math.abs(v - prev.kg) > prev.kg * 0.08 && !err?.startsWith('That is')) return setErr(`That is a big change from ${fmt(prev.kg, u)}. Tap Save again if it is right.`);
    get().put('bodyweight', { id: `bw-${date}`, modifiedAt: 0, date, kg: v });
    setErr(null);
    setKg('');
    if (date === ymd(nowMs())) {
      giveXp('bodyweight', date);
      logDone();
    }
    toast('Weigh-in saved');
  };
  const [tgt, setTgt] = useState<string | null>(null);
  const [tgtErr, setTgtErr] = useState<string | null>(null);
  const saveTarget = () => {
    const n = parseNum(tgt ?? '');
    const t = n === undefined ? undefined : toKg(n, u);
    if (t === undefined || t < 35 || t > 250) return setTgtErr(`Enter a weight from ${fmt(35, u)} to ${fmt(250, u)}.`);
    get().put('goals', { ...goal, id: goal?.id ?? makeId(), modifiedAt: 0, kind: 'bodyweight', title: `Bodyweight ${fmt(t, u)}`, target: t });
    setTgt(null);
    toast('Target saved');
  };
  const avg = s.weekAvg ?? s.latest?.kg;
  const fed = [...FEDERATIONS, ...Object.values(d.db.federations)].find((f) => f.id === me.federation) ?? FEDERATIONS[0];
  const lim = avg && me.weightClass ? toLimit(me.weightClass, avg) : null;
  const pts = list.slice(0, 200).reverse().map((x) => ({ x: fromYmd(x.date).getTime(), y: fromKg(x.kg, u), label: niceDate(x.date) }));
  return (
    <Screen title="Bodyweight" narrow tint={c.silver}>
      <Panel raised style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field style={{ flex: 1.2 }} label="Today's weight" numeric suffix={u} value={kg} onChange={(v) => { setKg(v); setErr(null); }} placeholder={s.latest ? String(fromKg(s.latest.kg, u)) : '0'} error={err} />
          <Field style={{ flex: 1 }} label="Date" value={date} onChange={setDate} />
        </View>
        <Btn title="Save weigh-in" onPress={save} />
      </Panel>
      <Grid min={120} cells={[
        { label: 'Latest', value: s.latest ? fmt(s.latest.kg, u) : '–', sub: s.latest ? niceDate(s.latest.date) : undefined }, { label: '7-day average', value: s.weekAvg ? fmt(r1(s.weekAvg), u) : '–' }, { label: '30-day average', value: s.monthAvg ? fmt(r1(s.monthAvg), u) : '–' },
        { label: 'Rate', value: s.ratePerWeek === null ? '–' : `${s.ratePerWeek >= 0 ? '+' : ''}${fmt(r1(s.ratePerWeek), u)}`, sub: s.ratePerWeek === null ? 'Needs 4 over 10 days' : 'a week, last 30 days' },
      ]} />
      {pts.length ? <View><Head sub="Weigh-ins, with the weekly average">Trend</Head><Panel><LineChart unit={u} series={[{ id: 'd', label: 'Weigh-ins', color: c.silver, points: pts, faint: true }, { id: 'w', label: 'Weekly average', color: c.orange, points: weeklyBw(list).map((q) => ({ ...q, y: fromKg(q.y, u) })) }]} target={goal?.target ? { y: fromKg(goal.target, u), label: `Target ${fmt(goal.target, u)}` } : undefined} /></Panel></View> : <Empty icon="scale" title="No weigh-ins yet" text="One a day, or one a week, is enough for a trend." />}
      <View>
        <Head>Weight class</Head>
        <Panel style={{ gap: 6 }}>
          {me.sex && avg ? <T k="body">At {fmt(r1(avg), u)} you fall in the {weightClass(fed, me.sex, avg)} kg class ({fed.name}).</T> : <T k="small">Add your scoring category and a weigh-in to see your class.</T>}
          {lim !== null ? <T k="strong" color={lim >= 0 ? c.good : c.warn}>{lim >= 0 ? `${fmt(r1(lim), u)} under your ${me.weightClass} kg limit` : `${fmt(r1(-lim), u)} over your ${me.weightClass} kg limit`}</T> : null}
          <Btn small kind="ghost" title="Change class" onPress={() => go('/athlete/edit')} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
        </Panel>
      </View>
      <View>
        <Head>Target</Head>
        <Panel style={{ gap: 10 }}>
          <Field key={`${u}-${goal?.target ?? ''}`} label="Target bodyweight (optional)" numeric suffix={u} value={tgt ?? (goal?.target ? String(fromKg(goal.target, u)) : '')} onChange={(v) => { setTgt(v); setTgtErr(null); }} placeholder="–" error={tgtErr} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn small title="Save target" disabled={tgt === null} onPress={saveTarget} />
            {goal ? <Btn small kind="ghost" title="Clear target" onPress={() => void confirm('Clear the target?', undefined, 'Clear', true).then((ok) => { if (ok) { get().remove('goals', goal.id); setTgt(null); } })} /> : null}
          </View>
        </Panel>
        {goal?.target && avg && Math.abs(avg - goal.target) / avg > 0.05 ? <View style={{ marginTop: 10 }}><Note>For larger changes, a slow rate (under about 1% of bodyweight a week) and advice from a qualified dietitian are the safe route.</Note></View> : null}
      </View>
      {list.length ? <View><Head>History</Head><List>{list.slice(0, 30).map((x, i, a) => <Row key={x.id} title={fmt(x.kg, u)} sub={niceDate(x.date, true)} right={<IconBtn name="trash" label={`Delete ${niceDate(x.date)}`} color={c.mute} size={18} onPress={() => void confirm('Delete this weigh-in?', undefined, 'Delete', true).then((ok) => ok && get().remove('bodyweight', x.id))} />} last={i === a.length - 1} />)}</List></View> : null}
      <Btn small kind="ghost" title="Use latest in my profile" onPress={() => { if (s.latest) { setProfile({ bodyweightKg: s.latest.kg }); toast('Profile updated'); } }} disabled={!s.latest} />
    </Screen>
  );
}
