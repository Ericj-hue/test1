import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BarChart, LineChart } from '@/components/charts';
import { catColor, ExerciseEditor, MUSCLES } from '@/components/ExercisePicker';
import { setText } from '@/components/session';
import { Btn, Chips, confirm, Empty, go, Grid, Head, List, Panel, Row, Screen, T, toast } from '@/components/ui';
import { e1Series, fmt, fmtBig, fromKg, heaviestSeries, isHard, niceDate, tonnage, volumeSeries, type Bucket } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { doneWorkouts } from '@/store/actions';

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const u = useUnit();
  const [b, setB] = useState<Bucket>('week');
  const [edit, setEdit] = useState(false);
  const x = d.ex[id];
  if (!x) return <Screen title="Not found"><Empty icon="train" title="Exercise removed" text="Past sessions still show its sets." /></Screen>;
  const s = d.sets.filter((q) => q.exerciseId === id);
  const col = catColor(x);
  const best = d.records.byExercise[id];
  const e = Math.max(0, ...s.map((q) => q.e1 ?? 0));
  const rm = d.records.repMax[id] ?? {};
  const ws = doneWorkouts(d.db).filter((w) => w.exercises.some((q) => q.exerciseId === id)).slice(0, 12);
  const conv = (p: ReturnType<typeof e1Series>) => p.map((q) => ({ ...q, y: fromKg(q.y, u) }));
  return (
    <Screen title={x.name} sub={x.muscles.map((m) => MUSCLES[m]).join(', ')} tint={col} narrow>
      <Grid min={120} cells={[{ label: 'Heaviest', value: best ? fmt(best.set.kg, u) : '–', sub: best ? `× ${best.set.reps}, ${niceDate(best.date)}` : undefined }, { label: 'Estimated max', value: e ? fmt(e, u) : '–' }, { label: 'Sessions', value: String(new Set(s.map((q) => q.workout.id)).size) }, { label: `Lifetime (${u})`, value: fmtBig(tonnage(s.filter((q) => isHard(q.set))), u) }]} />
      {s.length ? (
        <>
          <Chips wrap={false} options={[{ v: 'day', label: 'Day' }, { v: 'week', label: 'Week' }, { v: 'month', label: 'Month' }, { v: 'year', label: 'Year' }]} value={b} onChange={setB} />
          <View><Head>Progression</Head><Panel><LineChart unit={u} series={[{ id: 'e', label: 'Estimated max', color: '#F97316', points: conv(e1Series(s, b, u)) }, { id: 'h', label: 'Heaviest set', color: '#8FA3BF', points: conv(heaviestSeries(s, b)) }]} /></Panel></View>
          <View><Head>Volume</Head><Panel><BarChart unit={u} data={volumeSeries(s, b).slice(-24).map((q) => ({ label: q.label, y: fromKg(q.y, u) }))} /></Panel></View>
          <View><Head>Rep records</Head><List>{Object.entries(rm).sort((p, q) => Number(p[0]) - Number(q[0])).map(([n, q], i, a) => <Row key={n} title={`${n} rep${n === '1' ? '' : 's'}`} sub={niceDate(q.date, true)} right={<T k="num" size={21}>{fmt(q.set.kg, u)}</T>} onPress={() => go(`/session/${q.workout.id}`)} last={i === a.length - 1} />)}</List></View>
          <View><Head>Sessions</Head><List>{ws.map((w, i) => <Row key={w.id} title={niceDate(w.startedAt, true)} sub={w.exercises.filter((q) => q.exerciseId === id).flatMap((q) => q.sets.filter(isHard).map((k) => setText(k, u))).join(', ')} onPress={() => go(`/session/${w.id}`)} last={i === ws.length - 1} />)}</List></View>
        </>
      ) : <Empty icon="train" title="Not logged yet" text="Add it to a session to start its history." />}
      {x.custom ? <View style={{ flexDirection: 'row', gap: 10 }}><Btn title="Edit" kind="ghost" onPress={() => setEdit(true)} /><Btn title="Delete" kind="danger" onPress={() => void confirm('Delete exercise?', 'Sets already logged are kept, shown as a removed exercise.', 'Delete', true).then((ok) => { if (ok) { get().remove('exercises', x.id); router.replace('/exercises'); toast('Deleted'); } })} /></View> : null}
      {edit ? <ExerciseEditor open onClose={() => setEdit(false)} edit={x} /> : null}
    </Screen>
  );
}
