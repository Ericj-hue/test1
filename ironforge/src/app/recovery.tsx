import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { BodyMap } from '@/components/BodyMap';
import { BarChart, LineChart, Ring } from '@/components/charts';
import { NumField } from '@/components/ProfileForm';
import { Btn, Chips, Cols, Empty, Field, go, Head, List, Note, Panel, Row, Scale, Screen, Sheet, T, toast, ToggleRow } from '@/components/ui';
import { addDays, AREA_LABEL, correlations, fromYmd, mean, niceDate, painWarning, r1, readiness, RED_FLAGS, SORE_AREAS, tonnage, isHard, weekOf, ymd, type Recovery, nowMs } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { giveXp, logDone } from '@/store/actions';
import { c } from '@/theme';

export default function RecoveryScreen() {
  const d = useData();
  const u = useUnit();
  const today = ymd(d.now);
  const list = Object.values(d.db.recovery).sort((a, b) => a.date.localeCompare(b.date));
  const now = list.find((r) => r.date === today);
  const [open, setOpen] = useState<string | null>(null);
  const v = readiness(now);
  const warn = painWarning(list, d.now);
  const pts = list.slice(-60);
  const series = (f: (r: Recovery) => number | null | undefined) => pts.map((r) => ({ x: fromYmd(r.date).getTime(), y: f(r), label: niceDate(r.date) })).filter((p): p is { x: number; y: number; label: string } => p.y !== null && p.y !== undefined);
  const week = list.filter((r) => r.date > addDays(today, -7));
  const areas = SORE_AREAS.map((a) => ({ a, v: mean(week.map((r) => r.soreness[a] ?? 0)) || 0 })).sort((x, y) => y.v - x.v);
  const weeks = Array.from({ length: 10 }, (_, i) => addDays(weekOf(d.now), -7 * (9 - i)));
  const cor = correlations(d.sets, Object.values(d.db.bodyweight), list);
  return (
    <Screen title="Recovery lab" sub="How you feel, in your own words and numbers." art={art.recovery} artHeight={280}>
      {warn ? <Note tone={warn.level === 'stop' ? 'stop' : 'warn'} title={warn.level === 'stop' ? 'Please get this checked' : 'Go carefully'}>{warn.text}</Note> : null}
      <Panel raised style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>
        <Ring size={124} stroke={9} value={v === null ? null : v / 100} label={v === null ? '–' : String(v)} sub="readiness" color={v === null ? c.mute : v >= 60 ? c.good : v >= 40 ? c.warn : c.bad} />
        <View style={{ flex: 1, minWidth: 220, gap: 10 }}>
          <T k="h2">{now ? (v === null ? 'Logged' : v >= 70 ? 'Feeling ready' : v >= 45 ? 'Moderate' : 'Take it easier') : 'How are you today?'}</T>
          <T k="small">{now ? `${now.sleepH ? `${now.sleepH} h sleep. ` : ''}${now.restDay ? 'Rest day. ' : ''}${now.notes ?? ''}` : 'Sleep, energy and soreness. About thirty seconds.'}</T>
          <Btn title={now ? 'Edit check-in' : 'Check in'} onPress={() => setOpen(today)} style={{ alignSelf: 'flex-start' }} />
        </View>
      </Panel>
      <T k="label">Readiness summarises your own answers. It is not a medical assessment.</T>
      {list.length < 2 ? <Empty icon="heart" title="Trends start with a few check-ins" text="Three or four a week is plenty." /> : (
        <>
          <Cols min={360}>
            <View><Head>Readiness</Head><Panel><LineChart unit="/100" area series={[{ id: 'r', label: 'Readiness', color: c.orange, points: series(readiness) }]} /></Panel></View>
            <View><Head>Sleep</Head><Panel><LineChart unit="h" area series={[{ id: 's', label: 'Sleep', color: '#7DB2FF', points: series((r) => r.sleepH) }]} zero /></Panel></View>
            <View><Head sub="5 is worst for both">Fatigue and stress</Head><Panel><LineChart unit="/5" series={[{ id: 'f', label: 'Fatigue', color: '#E5850F', points: series((r) => r.fatigue) }, { id: 't', label: 'Stress', color: '#3A86F5', points: series((r) => r.stress) }]} /></Panel></View>
            <View><Head>Training volume</Head><Panel><BarChart unit={u} data={weeks.map((k) => ({ label: niceDate(k), y: Math.round(tonnage(d.sets.filter((s) => weekOf(s.date) === k && isHard(s.set))) * (u === 'kg' ? 1 : 2.2046)) }))} format={(y) => (y >= 10000 ? `${Math.round(y / 1000)}k` : String(y))} /></Panel></View>
          </Cols>
          <Cols min={340}>
            <View><Head sub="Average over seven days">Soreness</Head><Panel style={{ gap: 9 }}>{areas.map((x) => <View key={x.a} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T k="small" style={{ width: 92 }}>{AREA_LABEL[x.a]}</T><View style={{ flex: 1, height: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 2 }}><View style={{ height: 8, width: `${(x.v / 5) * 100}%`, backgroundColor: c.orange, borderRadius: 2 }} /></View><T k="strong" style={{ width: 34, textAlign: 'right' }}>{r1(x.v)}</T></View>)}</Panel></View>
            <View><Head sub="A link is not a cause">What moves together</Head>{cor.length ? <List>{cor.map((x, i) => <Row key={x.a + x.b} title={`${x.a} and ${x.b.toLowerCase()}`} sub={x.text} right={<T k="num" size={20}>{x.r >= 0 ? '+' : ''}{x.r.toFixed(2)}</T>} last={i === cor.length - 1} />)}</List> : <Panel><T k="small">Needs six weeks with both training and check-ins.</T></Panel>}</View>
          </Cols>
          <View><Head>Check-ins</Head><List>{[...list].reverse().slice(0, 14).map((r, i, a) => <Row key={r.id} title={niceDate(r.date, true)} sub={[r.sleepH && `${r.sleepH} h sleep`, r.restDay && 'rest day', r.pain ? `pain ${r.pain}/10` : '', r.notes].filter(Boolean).join(', ') || undefined} right={<T k="num" size={20}>{readiness(r) ?? '–'}</T>} onPress={() => setOpen(r.date)} last={i === a.length - 1} />)}</List></View>
        </>
      )}
      <Cols min={220}><Panel onPress={() => go('/nutrition')} label="Nutrition"><T k="h3">Nutrition</T><T k="small">Calories, protein, water</T></Panel><Panel onPress={() => go('/bodyweight')} label="Bodyweight"><T k="h3">Bodyweight</T><T k="small">Trend and class</T></Panel></Cols>
      {open ? <CheckIn key={open} date={open} onClose={() => setOpen(null)} /> : null}
    </Screen>
  );
}

function CheckIn({ date, onClose }: { date: string; onClose: () => void }) {
  const cur = get().db.recovery[`rc-${date}`] ?? Object.values(get().db.recovery).find((r) => r.date === date);
  const [r, setR] = useState<Recovery>(cur ?? { id: `rc-${date}`, modifiedAt: 0, date, soreness: {} });
  const [tryRest, setTry] = useState(date);
  const set = (p: Partial<Recovery>) => setR((x) => ({ ...x, ...p }));
  void tryRest;
  void setTry;
  const save = () => {
    const any = r.sleepH !== undefined || r.energy || r.fatigue || r.stress || r.motivation || r.sleepQ || Object.keys(r.soreness).length || r.pain !== undefined || r.restDay || r.notes || r.symptoms?.length;
    if (!any) return toast('Answer at least one question', 'bad');
    get().put('recovery', r);
    if (date === ymd(nowMs())) {
      giveXp('recovery', date);
      logDone();
    }
    onClose();
    const w = painWarning(Object.values(get().db.recovery));
    toast(w ? 'Saved. Please read the note about pain.' : 'Check-in saved', w ? 'info' : 'good');
  };
  return (
    <Sheet open onClose={onClose} title={date === ymd(nowMs()) ? 'Recovery check-in' : niceDate(date, true)} footer={<Btn title="Save check-in" onPress={save} />}>
      <NumField label="Sleep (hours)" value={r.sleepH} lo={0} hi={16} suffix="h" onChange={(sleepH) => set({ sleepH })} />
      <Scale label="Sleep quality" lo="Poor" hi="Great" value={r.sleepQ} onChange={(sleepQ) => set({ sleepQ })} />
      <Scale label="Energy" lo="Drained" hi="Full" value={r.energy} onChange={(energy) => set({ energy })} />
      <Scale label="Motivation" lo="None" hi="High" value={r.motivation} onChange={(motivation) => set({ motivation })} />
      <Scale label="Fatigue" lo="Fresh" hi="Exhausted" value={r.fatigue} onChange={(fatigue) => set({ fatigue })} />
      <Scale label="Stress" lo="Calm" hi="Very high" value={r.stress} onChange={(stress) => set({ stress })} />
      <T k="strong">Muscle soreness</T>
      <BodyMap value={r.soreness} onChange={(a, v) => set({ soreness: { ...r.soreness, [a]: v } })} />
      <Chips multi options={SORE_AREAS.map((a) => ({ v: a, label: r.soreness[a] ? `${AREA_LABEL[a]} ${r.soreness[a]}` : AREA_LABEL[a] }))} value={SORE_AREAS.filter((a) => r.soreness[a])} onChange={(a) => set({ soreness: { ...r.soreness, [a]: ((r.soreness[a] ?? 0) + 1) % 6 } })} />
      <NumField label="Pain, not soreness (0–10)" value={r.pain} lo={0} hi={10} onChange={(pain) => set({ pain })} />
      {(r.pain ?? 0) >= 3 ? <Field label="Where and when" value={r.painNote ?? ''} onChange={(painNote) => set({ painNote })} /> : null}
      <T k="strong">Anything unusual?</T>
      <Chips multi options={RED_FLAGS.map((v) => ({ v, label: v }))} value={r.symptoms ?? []} onChange={(s) => set({ symptoms: (r.symptoms ?? []).includes(s) ? r.symptoms!.filter((x) => x !== s) : [...(r.symptoms ?? []), s] })} />
      {r.symptoms?.length || (r.pain ?? 0) >= 6 ? <Note tone="stop" title="Stop heavy lifting">Have this looked at by a doctor or physiotherapist. Chest pain, fainting or loss of feeling needs urgent care.</Note> : null}
      <ToggleRow title="Rest day" value={!!r.restDay} onChange={(restDay) => set({ restDay })} last />
      <Field label="Notes" value={r.notes ?? ''} onChange={(notes) => set({ notes })} multiline />
    </Sheet>
  );
}
