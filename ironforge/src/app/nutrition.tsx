import { useState } from 'react';
import { View } from 'react-native';

import { BarChart } from '@/components/charts';
import { NumField } from '@/components/ProfileForm';
import { Btn, Cols, Empty, Field, Grid, Head, IconBtn, List, Note, Panel, Row, Screen, T, toast } from '@/components/ui';
import { addDays, mean, niceDate, r1, ymd, type Nutrition } from '@/engine';
import { get, useData } from '@/store';
import { c } from '@/theme';

export default function NutritionScreen() {
  const d = useData();
  const [date, setDate] = useState(ymd(d.now));
  const list = Object.values(d.db.nutrition).sort((a, b) => b.date.localeCompare(a.date));
  const week = list.filter((n) => n.date > addDays(ymd(d.now), -7));
  const avg = (f: (n: Nutrition) => number | undefined) => {
    const v = week.map(f).filter((x): x is number => x !== undefined);
    return v.length ? mean(v) : null;
  };
  const days = Array.from({ length: 14 }, (_, i) => addDays(ymd(d.now), i - 13));
  const by = (k: string) => list.find((n) => n.date === k);
  const show = (n: number | null, s: string) => (n === null ? '–' : `${Math.round(n)}${s}`);
  return (
    <Screen title="Nutrition" sub="A simple daily log beside your training." narrow tint={c.good}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn name="back" label="Day before" onPress={() => setDate(addDays(date, -1))} />
        <T k="h3" center style={{ flex: 1 }}>{date === ymd(d.now) ? 'Today' : niceDate(date, true)}</T>
        <IconBtn name="next" label="Day after" disabled={date >= ymd(d.now)} onPress={() => setDate(addDays(date, 1))} />
      </View>
      <Day key={date} date={date} cur={by(date)} />
      <Grid min={110} cells={[{ label: 'Calories', value: show(avg((n) => n.kcal), ''), sub: '7-day average' }, { label: 'Protein', value: show(avg((n) => n.protein), ' g') }, { label: 'Carbs', value: show(avg((n) => n.carbs), ' g') }, { label: 'Fat', value: show(avg((n) => n.fat), ' g') }, { label: 'Water', value: avg((n) => n.waterL) === null ? '–' : `${r1(avg((n) => n.waterL)!)} L` }]} />
      {list.length ? (
        <Cols min={300}>
          <View><Head>Calories</Head><Panel><BarChart unit="kcal" data={days.map((k) => ({ label: niceDate(k), y: by(k)?.kcal ?? 0 }))} /></Panel></View>
          <View><Head>Protein</Head><Panel><BarChart unit="g" color={c.good} data={days.map((k) => ({ label: niceDate(k), y: by(k)?.protein ?? 0 }))} /></Panel></View>
        </Cols>
      ) : <Empty icon="food" title="Nothing logged yet" text="Any one number is enough for a day." />}
      {list.length ? <List>{list.slice(0, 14).map((n, i, a) => <Row key={n.id} title={niceDate(n.date, true)} sub={[n.kcal && `${n.kcal} kcal`, n.protein && `${n.protein} g protein`, n.waterL && `${n.waterL} L`].filter(Boolean).join(', ')} onPress={() => setDate(n.date)} last={i === a.length - 1} />)}</List> : null}
      <Note>IRONFORGE does not set diets. Food-database import is not connected; numbers are entered by you.</Note>
    </Screen>
  );
}
function Day({ date, cur }: { date: string; cur?: Nutrition }) {
  const [n, setN] = useState<Nutrition>(cur ?? { id: `nu-${date}`, modifiedAt: 0, date });
  const set = (p: Partial<Nutrition>) => setN((x) => ({ ...x, ...p }));
  return (
    <Panel raised style={{ gap: 12 }}>
      <Cols min={130}>
        <NumField label="Calories" value={n.kcal} lo={0} hi={15000} suffix="kcal" onChange={(kcal) => set({ kcal })} />
        <NumField label="Protein" value={n.protein} lo={0} hi={800} suffix="g" onChange={(protein) => set({ protein })} />
        <NumField label="Carbs" value={n.carbs} lo={0} hi={2000} suffix="g" onChange={(carbs) => set({ carbs })} />
        <NumField label="Fat" value={n.fat} lo={0} hi={800} suffix="g" onChange={(fat) => set({ fat })} />
        <NumField label="Water" value={n.waterL} lo={0} hi={15} suffix="L" onChange={(waterL) => set({ waterL })} />
      </Cols>
      <Field label="Meals" value={n.notes ?? ''} onChange={(notes) => set({ notes })} multiline />
      <Field label="Around training" value={n.training ?? ''} onChange={(training) => set({ training })} placeholder="Pre-session meal, caffeine, how it sat" />
      <Btn title="Save day" onPress={() => { if (n.kcal === undefined && n.protein === undefined && n.carbs === undefined && n.fat === undefined && n.waterL === undefined && !n.notes && !n.training) return toast('Enter at least one thing', 'bad'); get().put('nutrition', n); toast('Saved'); }} />
    </Panel>
  );
}
