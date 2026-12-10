import { Redirect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { badges, liftArt } from '@/art';
import { recordTitle, replay } from '@/components/Celebration';
import { BarChart, LineChart } from '@/components/charts';
import { setText } from '@/components/session';
import { Btn, Chips, Cols, CountUp, Empty, go, Grid, Head, List, Note, Panel, Row, Screen, T, Tag } from '@/components/ui';
import { ACHIEVEMENTS, ago, avgRpe, byLift, currentWeek, e1Series, fmt, fmtBig, forecast, fromKg, heaviestSeries, isHard, LIFT_NAME, LIFTS, niceDate, plannedLoad, plateau, r1, RELIABILITY_TEXT, reliability, scaledCount, testedSeries, trend, variations, volumeSeries, weekInfo, ymd, type Bucket, type Lift } from '@/engine';
import { useData, useUnit } from '@/store';
import { doneWorkouts } from '@/store/actions';
import { alpha, c, LIFT_COLOR, LIFT_TAG, LIFT_TEXT, useLayout } from '@/theme';

const ZONE: Record<Lift, string> = { squat: 'Squat zone', bench: 'Bench arena', deadlift: 'Deadlift pit' };

export default function LiftZone() {
  const { lift } = useLocalSearchParams<{ lift: string }>();
  if (!(LIFTS as string[]).includes(lift)) return <Redirect href="/" />;
  return <Zone key={lift} lift={lift as Lift} />;
}
function Zone({ lift }: { lift: Lift }) {
  const d = useData();
  const u = useUnit();
  const { gutter } = useLayout();
  const [b, setB] = useState<Bucket>('week');
  const [view, setView] = useState<'e1' | 'heavy' | 'tested'>('e1');
  const col = LIFT_COLOR[lift];
  const main = d.sets.filter(byLift(d.ex, lift, true));
  const all = d.sets.filter(byLift(d.ex, lift));
  const best = d.records.best[lift];
  const tested = d.records.tested[lift];
  const e = d.records.e1[lift];
  const t = trend(main, 8, d.now);
  const pl = plateau(main, lift, 5, d.now);
  const fc = b === 'week' && view === 'e1' ? forecast(main, 6, d.now) : null;
  const pts = (view === 'e1' ? e1Series(main, b, u) : view === 'heavy' ? heaviestSeries(main, b) : testedSeries(main, b)).map((p) => ({ ...p, y: fromKg(p.y, u) }));
  const rm = d.records.repMax;
  const ids = Object.values(d.ex).filter((x) => x.category === lift && x.main).map((x) => x.id);
  const reps = [1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({ n, s: ids.map((i) => rm[i]?.[n]).filter(Boolean).sort((a, z) => z.set.kg - a.set.kg)[0] }));
  const sessions = doneWorkouts(d.db).filter((w) => w.exercises.some((x) => d.ex[x.exerciseId]?.category === lift)).slice(0, 5);
  const ach = ACHIEVEMENTS.filter((a) => a.group.toLowerCase() === lift);
  const p = Object.values(d.db.programs).find((x) => x.active);
  const info = p ? weekInfo(p, currentWeek(p, ymd(d.now)) ?? 0) : null;
  const planned = p ? p.days.flatMap((day) => day.exercises.filter((x) => d.ex[x.exerciseId]?.category === lift).map((x) => ({ day, x }))) : [];
  const vids = Object.values(d.db.videos).filter((v) => v.lift === lift).sort((a, z) => z.date - a.date);
  const tech = doneWorkouts(d.db).flatMap((w) => w.exercises.filter((x) => d.ex[x.exerciseId]?.category === lift && (x.notes || x.sets.some((s) => s.notes))).map((x) => ({ w, x }))).slice(0, 5);
  const recs = d.records.events.filter((r) => r.lift === lift).slice(-5).reverse();
  const rpe = avgRpe(all.filter((s) => s.at > d.now - 28 * 86400000));
  return (
    <Screen
      art={liftArt[lift]} artHeight={460} artPosition="top center" tint={col}
      hero={
        <View style={{ paddingHorizontal: gutter, paddingBottom: 20, gap: 2 }}>
          <T k="h3" color={LIFT_TEXT[lift]}>{ZONE[lift]}, {LIFT_TAG[lift].toLowerCase()}</T>
          <T k="h1" style={{ fontSize: 44, lineHeight: 46 }}>{LIFT_NAME[lift]}</T>
          {best ? <CountUp to={fromKg(best.kg, u)} format={(n) => `${Math.round(n * 100) / 100} ${u}`} size={84} style={{ lineHeight: 96 }} /> : <T k="h2">No record yet</T>}
          {best ? <T k="small" color={c.silver}>{best.source === 'reported' ? 'Reported by you' : best.source === 'meet' ? 'Lifted in competition' : best.reps === 1 ? 'Tested single' : `Heaviest weight, ${best.reps} reps`}{best.date ? `, ${niceDate(best.date, true)}` : ''}</T> : null}
        </View>
      }
    >
      <Grid min={130} cells={[
        { label: 'Tested single', value: tested ? fmt(tested.kg, u) : '–', sub: tested?.date ? ago(tested.date, d.now) : undefined },
        { label: 'Estimated max', value: e ? fmt(e.kg, u) : '–', sub: e ? `${fmt(e.from.set.kg, u, false)} × ${e.from.set.reps}` : undefined, color: LIFT_TEXT[lift] },
        { label: '8-week trend', value: t.verdict === 'unknown' ? '–' : `${t.perWeek >= 0 ? '+' : ''}${fmt(r1(t.perWeek), u)}`, sub: t.verdict === 'unknown' ? `${t.n} of 4 sessions needed` : `a week, ${t.verdict}` },
        { label: 'Average RPE', value: rpe === null ? '–' : String(r1(rpe)), sub: 'Last 4 weeks' },
        { label: 'Frequency', value: `${r1(new Set(all.filter((s) => s.at > d.now - 28 * 86400000).map((s) => s.workout.id)).size / 4)}x`, sub: 'a week, last 4 weeks' },
      ]} />
      {e ? <T k="label">{RELIABILITY_TEXT[reliability(e.from.set.reps) ?? 'low']}</T> : null}
      {pl ? <Note tone="info" title={`Levelled off for ${pl.weeks} weeks`}>Best estimate {fmt(pl.best, u)} on {niceDate(pl.since)}.{pl.volumeChange !== null ? ` Volume ${pl.volumeChange >= 0 ? '+' : ''}${Math.round(pl.volumeChange)}% on the month before.` : ''}</Note> : null}
      <View>
        <Head>Progression</Head>
        <Panel style={{ gap: 12 }}>
          <Chips wrap={false} color={col} options={[{ v: 'e1', label: 'Estimated max' }, { v: 'heavy', label: 'Heaviest set' }, { v: 'tested', label: 'Tested singles' }]} value={view} onChange={setView} />
          <Chips wrap={false} color={col} options={[{ v: 'day', label: 'Day' }, { v: 'week', label: 'Week' }, { v: 'month', label: 'Month' }, { v: 'year', label: 'Year' }]} value={b} onChange={setB} />
          <LineChart unit={u} area series={[{ id: lift, label: LIFT_NAME[lift], color: col, points: pts }]} band={fc?.points.map((q) => ({ x: q.x, y: fromKg(q.y, u), lo: fromKg(q.lo, u), hi: fromKg(q.hi, u) }))} bandColor={col} />
          {fc ? <T k="label">Shaded: where the recent trend points over six weeks (80% range, {fc.n} sessions). A trend, not a promise.</T> : null}
        </Panel>
      </View>
      <View>
        <Head>Weekly volume</Head>
        <Panel><BarChart unit={u} color={col} data={volumeSeries(all, 'week').slice(-16).map((q) => ({ label: q.label, y: fromKg(q.y, u) }))} /></Panel>
      </View>
      <View>
        <Head>Best at each rep count</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: c.line, borderWidth: 1, borderColor: c.line }}>
          {reps.map(({ n, s }) => <View key={n} style={{ flexGrow: 1, flexBasis: 78, backgroundColor: c.card, padding: 12 }}><T k="label">{n} rep{n > 1 ? 's' : ''}</T><T k="num" size={23}>{s ? fmt(s.set.kg, u, false) : '–'}</T><T k="label" style={{ fontSize: 11.5 }}>{s ? niceDate(s.date) : ''}</T></View>)}
        </View>
      </View>
      <Cols min={340}>
        <View>
          <Head>Variations</Head>
          {all.length ? <List>{variations(all, d.ex).map((v, i, a) => <Row key={v.id} title={v.name} sub={`${v.sessions} sessions, ${v.sets} sets, ${fmtBig(v.kg, u)} ${u}`} right={<T k="num" size={20}>{fmt(v.best, u, false)}</T>} onPress={() => go(`/exercise/${v.id}`)} last={i === a.length - 1} />)}</List> : <Empty icon={lift} title="Nothing logged yet" text="Log a session and it appears here." action="Start a session" onPress={() => go('/train')} />}
        </View>
        <View>
          <Head>Recent sessions</Head>
          <List>
            {sessions.map((w, i) => <Row key={w.id} title={niceDate(w.startedAt)} sub={w.exercises.filter((x) => d.ex[x.exerciseId]?.category === lift).flatMap((x) => x.sets.filter(isHard).slice(0, 4).map((s) => setText(s, u))).join(', ')} onPress={() => go(`/session/${w.id}`)} last={i === sessions.length - 1} />)}
            {!sessions.length ? <View style={{ padding: 16 }}><T k="small">None yet.</T></View> : null}
          </List>
        </View>
      </Cols>
      {recs.length ? <View><Head>Records</Head><List>{recs.map((r, i) => <Row key={r.id} title={recordTitle(r)} sub={`${niceDate(r.date, true)}, +${fmt(r1(r.kg - r.previous), u)}. Tap to replay`} right={<T k="num" size={22}>{fmt(r.kg, u)}</T>} onPress={() => replay(r)} last={i === recs.length - 1} />)}</List></View> : null}
      <Cols min={340}>
        <View>
          <Head right={p ? <Btn small kind="ghost" title="Program" onPress={() => go(`/program/${p.id}`)} /> : undefined}>In your program</Head>
          <List>
            {planned.map(({ day, x }, i) => {
              const s = x.sets.find((q) => q.kind !== 'warmup');
              const l = s && p && info ? plannedLoad(p, d.ex[x.exerciseId], s, info, d.cfg) : null;
              return <Row key={x.id} title={`${day.name}: ${d.ex[x.exerciseId]?.name}`} sub={s && l && info ? `${scaledCount(s, info)} × ${s.reps}${l.kg ? ` at ${fmt(l.kg, u)}` : ''}, ${l.label}` : undefined} last={i === planned.length - 1} />;
            })}
            {!planned.length ? <View style={{ padding: 16 }}><T k="small">No active program includes this lift.</T></View> : null}
          </List>
        </View>
        <View>
          <Head right={<Btn small kind="ghost" title="Videos" onPress={() => go(`/videos?lift=${lift}`)} />}>Technique journal</Head>
          <List>
            {vids.slice(0, 2).map((v) => <Row key={v.id} icon="video" title={v.title} sub={`${niceDate(v.date)}, ${v.marks.length} notes`} onPress={() => go(`/video/${v.id}`)} />)}
            {tech.map(({ w, x }, i) => <Row key={x.id} icon="edit" title={niceDate(w.startedAt)} sub={[x.notes, ...x.sets.map((s) => s.notes)].filter(Boolean).join('. ')} onPress={() => go(`/session/${w.id}`)} last={i === tech.length - 1} />)}
            {!vids.length && !tech.length ? <View style={{ padding: 16 }}><T k="small">Notes on sets and lifting videos collect here.</T></View> : null}
          </List>
        </View>
      </Cols>
      <View>
        <Head>Achievements</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {ach.map((a) => {
            const got = !!d.db.unlocked[a.id];
            return <View key={a.id} style={{ width: 112, alignItems: 'center', gap: 4, opacity: got ? 1 : 0.35 }}><Image source={badges[a.badge]} style={{ width: 92, height: 92 }} contentFit="contain" alt="" /><T k="label" center color={c.silver}>{a.title}</T>{got ? <Tag color={LIFT_TEXT[lift]}>Unlocked</Tag> : <T k="label">{Math.min(99, Math.floor(((best?.kg ?? 0) / a.target) * 100))}%</T>}</View>;
          })}
        </View>
      </View>
      <View style={{ height: 2, backgroundColor: alpha(col, 0.5) }} />
    </Screen>
  );
}
