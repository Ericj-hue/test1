import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { BarChart, LineChart, Radar, ShareBar } from '@/components/charts';
import { MUSCLES } from '@/components/ExercisePicker';
import { Btn, Chips, Cols, Empty, Field, go, Grid, Head, List, Note, Panel, Row, Screen, T } from '@/components/ui';
import { addDays, avgRpe, byLift, correlations, e1Series, fmt, fmtBig, forecast, fromKg, heaviestSeries, inRange, intensitySeries, intensityZones, isHard, LIFT_NAME, LIFT_SHORT, LIFTS, liftShare, muscleSets, niceDate, periodStats, plateau, r1, rirSeries, rpeSeries, sessionSeries, setCountSeries, strengthDna, testedSeries, trend, validYmd, variations, volumeSeries, weeklyBw, ymd, type Bucket, type Lift, type LoggedSet, type Point, type Range } from '@/engine';
import { useData, useUnit } from '@/store';
import { c, LIFT_COLOR } from '@/theme';

const RANGES = [{ v: 30, label: '30 days' }, { v: 90, label: '90 days' }, { v: 182, label: '6 months' }, { v: 365, label: '1 year' }, { v: 0, label: 'Lifetime' }, { v: -1, label: 'Custom' }];
const TABS = [{ v: 'strength', label: 'Strength' }, { v: 'volume', label: 'Volume' }, { v: 'effort', label: 'Effort' }, { v: 'balance', label: 'Balance' }, { v: 'body', label: 'Body' }, { v: 'compare', label: 'Compare' }];
export const COL = { ...LIFT_COLOR, accessory: '#8B929C' };

export default function Stats() {
  const d = useData();
  const u = useUnit();
  const [tab, setTab] = useState('strength');
  const [days, setDays] = useState(182);
  const [b, setB] = useState<Bucket>('week');
  const [lift, setLift] = useState<Lift | 'all'>('all');
  const [from, setFrom] = useState(addDays(ymd(d.now), -60));
  const [to, setTo] = useState(ymd(d.now));
  const r: Range = days === 0 ? {} : days > 0 ? { from: addDays(ymd(d.now), -days) } : { from: validYmd(from) ? from : undefined, to: validYmd(to) ? to : undefined };
  const ranged = tab !== 'balance' && tab !== 'compare';
  const bad = ranged && days === -1 && (!validYmd(from) || !validYmd(to) || from > to);
  const sets = d.sets.filter((s) => inRange(s.date, r));
  const shown = sets.filter(byLift(d.ex, lift));
  const conv = (p: Point[]) => p.map((q) => ({ ...q, y: fromKg(q.y, u) }));
  const perLift = (f: (s: LoggedSet[], k: Bucket) => Point[], main = true, conversion = true) => (lift === 'all' ? LIFTS : [lift]).map((l) => ({ id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: conversion ? conv(f(sets.filter(byLift(d.ex, l, main)), b)) : f(sets.filter(byLift(d.ex, l, main)), b) }));
  const bar = (p: Point[], c2: string = c.orange, kg = true) => p.slice(-40).map((q) => ({ label: q.label, y: kg ? fromKg(q.y, u) : q.y, color: c2 }));
  const one = lift === 'all' ? c.orange : LIFT_COLOR[lift];
  return (
    <Screen title="Performance lab" back={false} art={art.stats} artHeight={240} sub="Everything here is calculated from what you logged.">
      <View style={{ gap: 10 }}>
        <Chips wrap={false} options={TABS} value={tab} onChange={setTab} />
        {ranged ? <Chips wrap={false} options={RANGES} value={days} onChange={setDays} /> : null}
        {ranged && days === -1 ? <View style={{ flexDirection: 'row', gap: 10 }}><Field style={{ flex: 1 }} label="From" value={from} onChange={setFrom} error={validYmd(from) ? null : 'YYYY-MM-DD'} /><Field style={{ flex: 1 }} label="To" value={to} onChange={setTo} error={validYmd(to) ? (from > to ? 'Must be after the start' : null) : 'YYYY-MM-DD'} /></View> : null}
        {ranged && tab !== 'body' ? <Chips wrap={false} options={[{ v: 'day', label: 'Daily' }, { v: 'week', label: 'Weekly' }, { v: 'month', label: 'Monthly' }, { v: 'year', label: 'Yearly' }]} value={b} onChange={setB} /> : null}
        {tab !== 'body' && tab !== 'compare' && tab !== 'balance' ? <Chips wrap={false} color={one} options={[{ v: 'all', label: 'All lifts' }, ...LIFTS.map((l) => ({ v: l, label: LIFT_SHORT[l] }))]} value={lift} onChange={(v) => setLift(v as Lift | 'all')} /> : null}
      </View>
      {!d.sets.length ? <Empty icon="stats" title="The lab needs data" text="Log a few sessions and your progression, volume and effort appear here." action="Start a session" onPress={() => go('/train')} /> : bad ? <Note tone="warn">Choose a valid date range.</Note> : tab === 'strength' ? (
        <>
          <View><Head sub="Best estimated max in each period. Estimates from 1–12 reps.">Strength progression</Head><Panel><LineChart unit={u} series={perLift((x, k) => e1Series(x, k, u))} /></Panel></View>
          <Cols min={360}>
            <View><Head sub="Heaviest completed set, record lifts only">Weight progression</Head><Panel><LineChart unit={u} series={perLift(heaviestSeries)} /></Panel></View>
            <View><Head sub="Singles actually lifted">Tested maxes</Head><Panel><LineChart unit={u} series={perLift(testedSeries).map((s) => ({ ...s, dots: true }))} /></Panel></View>
          </Cols>
          <View><Head sub="The last 120 days continued six weeks, with an 80% range">Where the trend points</Head><Panel><Forecasts lift={lift} /></Panel></View>
          <Plateaus />
        </>
      ) : tab === 'volume' ? (
        <>
          <View><Head sub="Weight × reps, warm-ups left out">Training volume</Head><Panel><BarChart unit={u} data={bar(volumeSeries(shown, b), one)} format={(y) => (y >= 10000 ? `${Math.round(y / 1000)}k` : String(Math.round(y)))} /></Panel></View>
          <Cols min={360}>
            <View><Head>Working sets</Head><Panel><BarChart unit="sets" data={bar(setCountSeries(shown, b), one, false)} /></Panel></View>
            <View><Head>Sessions</Head><Panel><BarChart unit="sessions" data={bar(sessionSeries(shown, b), one, false)} target={b === 'week' ? d.prefs.weeklyTarget : undefined} /></Panel></View>
          </Cols>
          <View><Head>Volume by lift</Head><Panel><ShareBar data={liftShare(sets, d.ex).map((x) => ({ label: x.key === 'accessory' ? 'Accessories' : LIFT_SHORT[x.key], value: x.kg, color: COL[x.key], text: `${fmtBig(x.kg, u)} ${u}, ${x.sets} sets` }))} /></Panel></View>
          <Cols min={360}>
            <View><Head sub="Hard sets. Supporting muscles count half.">Sets per muscle</Head><Panel style={{ gap: 9 }}>{muscleSets(shown, d.ex).slice(0, 11).map((m, _, a) => <View key={m.muscle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><T k="small" style={{ width: 88 }}>{MUSCLES[m.muscle]}</T><View style={{ flex: 1, height: 8, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 2 }}><View style={{ height: 8, width: `${(m.sets / a[0].sets) * 100}%`, backgroundColor: one, borderRadius: 2 }} /></View><T k="strong" style={{ width: 44, textAlign: 'right' }}>{m.sets}</T></View>)}</Panel></View>
            <View><Head>Variations</Head><List>{variations(shown, d.ex).slice(0, 8).map((v, i, a) => <Row key={v.id} title={v.name} sub={`${v.sets} sets in ${v.sessions} sessions`} right={<T k="num" size={19}>{fmt(v.best, u, false)}</T>} onPress={() => go(`/exercise/${v.id}`)} last={i === a.length - 1} />)}</List></View>
          </Cols>
        </>
      ) : tab === 'effort' ? (
        <>
          <Grid cells={[{ label: 'Average RPE', value: avgRpe(shown) === null ? '–' : String(r1(avgRpe(shown)!)) }, { label: 'Average in reserve', value: avgRpe(shown) === null ? '–' : String(r1(10 - avgRpe(shown)!)), sub: 'reps' }, { label: 'Sets with effort logged', value: `${Math.round((shown.filter((s) => isHard(s.set) && (s.set.rpe !== undefined || s.set.rir !== undefined)).length / Math.max(1, shown.filter((s) => isHard(s.set)).length)) * 100)}%` }]} />
          <Cols min={360}>
            <View><Head>Average RPE</Head><Panel><LineChart unit="RPE" series={[{ id: 'r', label: 'Average RPE', color: one, points: rpeSeries(shown, b) }]} format={(y) => String(r1(y))} /></Panel></View>
            <View><Head>Average reps in reserve</Head><Panel><LineChart unit="reps" series={[{ id: 'r', label: 'Reps in reserve', color: one, points: rirSeries(shown, b) }]} format={(y) => String(r1(y))} /></Panel></View>
          </Cols>
          <View><Head sub="Average load as a share of your best estimate in the 90 days before">Relative intensity</Head><Panel><LineChart unit="%" series={perLift((x, k) => intensitySeries(x, k, d.sets), false, false)} format={(y) => String(Math.round(y))} /></Panel></View>
          <Cols min={300}>{(lift === 'all' ? LIFTS : [lift]).map((l) => { const e = d.records.e1[l]?.kg; return <View key={l}><Head>{`${LIFT_SHORT[l]} zones`}</Head><Panel>{e ? <BarChart height={150} unit="sets" color={LIFT_COLOR[l]} data={intensityZones(sets.filter(byLift(d.ex, l, true)), e).map((z) => ({ label: z.label, y: z.sets }))} /> : <T k="small">No estimate yet.</T>}</Panel></View>; })}</Cols>
        </>
      ) : tab === 'balance' ? <Balance /> : tab === 'body' ? <Body b={b} r={r} /> : <Compare />}
      <Cols min={220}>
        {([['Strength DNA', 'Your profile on one page', '/dna'], ['1RM calculator', 'Formulas and percentages', '/e1rm'], ['Bodyweight', 'Trend, class and rate', '/bodyweight'], ['Recovery lab', 'Sleep, soreness, readiness', '/recovery'], ['Nutrition', 'Calories, protein, water', '/nutrition'], ['Reports', 'Weekly and monthly', '/reports'], ['Time machine', 'Replay past training', '/timemachine'], ['Scores', 'DOTS, Wilks and IPF GL', '/scores']] as const).map(([t, s, h]) => <Panel key={t} onPress={() => go(h)} label={t}><T k="h3">{t}</T><T k="small">{s}</T></Panel>)}
      </Cols>
    </Screen>
  );
}

function Forecasts({ lift }: { lift: Lift | 'all' }) {
  const d = useData();
  const u = useUnit();
  const [l, setL] = useState<Lift>('squat');
  const k = lift === 'all' ? l : lift;
  const s = d.sets.filter(byLift(d.ex, k, true));
  const f = forecast(s, 6, d.now);
  return (
    <View style={{ gap: 10 }}>
      {lift === 'all' ? <Chips wrap={false} color={LIFT_COLOR[k]} options={LIFTS.map((v) => ({ v, label: LIFT_SHORT[v] }))} value={k} onChange={setL} /> : null}
      {f ? (
        <>
          <LineChart unit={u} bandColor={LIFT_COLOR[k]} band={f.points.map((p) => ({ x: p.x, y: fromKg(p.y, u), lo: fromKg(p.lo, u), hi: fromKg(p.hi, u) }))} series={[{ id: k, label: LIFT_NAME[k], color: LIFT_COLOR[k], points: e1Series(s.filter((x) => x.at > d.now - 120 * 86400000), 'day', u).map((p) => ({ ...p, y: fromKg(p.y, u) })) }]} />
          <T k="small">{f.perWeek >= 0 ? 'Rising' : 'Falling'} about {fmt(r1(Math.abs(f.perWeek)), u)} a week, from {f.n} sessions (fit R² {f.r2.toFixed(2)}). {f.r2 < 0.3 ? 'The sessions vary a lot, so this says little.' : 'Progress usually slows with time.'}</T>
        </>
      ) : <T k="small">Needs six sessions over at least four weeks.</T>}
    </View>
  );
}
function Plateaus() {
  const d = useData();
  const u = useUnit();
  return (
    <View>
      <Head sub="No new best estimate in five weeks or more, while still training the lift">Plateau check</Head>
      <List>
        {LIFTS.map((l, i) => {
          const s = d.sets.filter(byLift(d.ex, l, true));
          const p = plateau(s, l, 5, d.now);
          const t = trend(s, 8, d.now);
          return <Row key={l} icon={l} color={LIFT_COLOR[l]} title={LIFT_NAME[l]} sub={p ? `Level for ${p.weeks} weeks since ${fmt(p.best, u)}` : t.verdict === 'unknown' ? 'Not enough sessions to judge' : t.verdict === 'rising' ? `Rising ${fmt(r1(t.perWeek), u)} a week` : t.verdict === 'falling' ? `Down ${Math.abs(Math.round(t.pct))}% over 8 weeks` : 'Steady'} onPress={() => go(`/lift/${l}`)} last={i === 2} />;
        })}
      </List>
    </View>
  );
}
function Balance() {
  const d = useData();
  const u = useUnit();
  const best = d.records.best;
  const bw = Object.values(d.db.bodyweight).sort((a, z) => z.date.localeCompare(a.date))[0]?.kg ?? d.profile?.bodyweightKg;
  const have = LIFTS.filter((l) => best[l]);
  if (have.length < 3) return <Empty icon="compare" title="Needs all three lifts" text="Log or report a best for squat, bench and deadlift to compare them." />;
  const bars = (p: Point[]) => p.map((q) => ({ ...q, y: fromKg(q.y, u) }));
  const index = LIFTS.map((l) => {
    const e = e1Series(d.sets.filter(byLift(d.ex, l, true)), 'month', u);
    return { id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: e.map((q) => ({ ...q, y: (q.y / e[0].y) * 100 })) };
  });
  const dna = strengthDna(d.sets, d.ex, d.over, d.prefs.weeklyTarget, d.now);
  return (
    <>
      <View><Head>Share of total</Head><Panel><ShareBar height={22} data={LIFTS.map((l) => ({ label: LIFT_SHORT[l], value: best[l]!.kg, color: LIFT_COLOR[l], text: fmt(best[l]!.kg, u) }))} /></Panel></View>
      <Grid cells={LIFTS.map((l) => ({ label: `${LIFT_SHORT[l]}, times bodyweight`, value: bw ? `${(best[l]!.kg / bw).toFixed(2)}x` : '–', sub: bw ? `at ${fmt(bw, u)}` : 'Log your bodyweight' }))} />
      <Cols min={360}>
        <View><Head sub="Each lift set to 100 in its first month">Growth compared</Head><Panel><LineChart unit="index" series={index} /></Panel></View>
        <View><Head sub="Against your own best and targets">Profile</Head><Panel><Radar axes={dna.axes} /></Panel></View>
      </Cols>
      <View><Head>Absolute strength</Head><Panel><LineChart unit={u} series={LIFTS.map((l) => ({ id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: bars(e1Series(d.sets.filter(byLift(d.ex, l, true)), 'month', u)) }))} /></Panel></View>
      <Note>Leverages differ between lifters, so no split makes a lift weak by itself. Compare each lift with its own history.</Note>
    </>
  );
}
function Body({ b, r }: { b: Bucket; r: Range }) {
  const d = useData();
  const u = useUnit();
  const bw = weeklyBw(Object.values(d.db.bodyweight).filter((x) => inRange(x.date, r)));
  const totals = e1Series(d.sets.filter((s) => inRange(s.date, r)), 'month');
  const rel = bw.map((w) => {
    const upto = LIFTS.map((l) => Math.max(0, ...d.sets.filter(byLift(d.ex, l, true)).filter((s) => s.e1 && s.date <= addDays(w.key, 6) && s.date > addDays(w.key, -84)).map((s) => s.e1!)));
    return upto.every((x) => x > 0) ? { ...w, y: upto.reduce((a, x) => a + x, 0) / w.y } : null;
  }).filter((x): x is Point => !!x);
  const cor = correlations(d.sets.filter((s) => inRange(s.date, r)), Object.values(d.db.bodyweight), Object.values(d.db.recovery));
  void b;
  void totals;
  return (
    <>
      <Cols min={360}>
        <View><Head sub="Weekly averages">Bodyweight</Head><Panel><LineChart unit={u} area series={[{ id: 'bw', label: 'Bodyweight', color: c.silver, points: bw.map((q) => ({ ...q, y: fromKg(q.y, u) })) }]} /></Panel></View>
        <View><Head sub="Estimated total (12-week best) divided by bodyweight">Relative strength</Head><Panel><LineChart unit="x" series={[{ id: 'rel', label: 'Times bodyweight', color: c.orange, points: rel }]} format={(y) => y.toFixed(2)} /></Panel></View>
      </Cols>
      <View>
        <Head sub="Same-week links in your own log. A link is not a cause.">What moves together</Head>
        {cor.length ? <List>{cor.map((x, i) => <Row key={x.a + x.b} title={`${x.a} and ${x.b.toLowerCase()}`} sub={x.text} right={<T k="num" size={20} color={Math.abs(x.r) < 0.3 ? c.mute : c.text}>{x.r >= 0 ? '+' : ''}{x.r.toFixed(2)}</T>} last={i === cor.length - 1} />)}</List> : <Empty icon="link" title="Needs six weeks" text="Log training with recovery check-ins and weigh-ins for six weeks to see links." />}
      </View>
    </>
  );
}
function Compare() {
  const d = useData();
  const u = useUnit();
  const t = ymd(d.now);
  const cycles = Object.values(d.db.cycles).sort((a, z) => z.start.localeCompare(a.start));
  const opts: { v: string; label: string; r: Range }[] = [
    { v: 'm0', label: 'Last 30 days', r: { from: addDays(t, -29), to: t } }, { v: 'm1', label: '30 days before', r: { from: addDays(t, -59), to: addDays(t, -30) } },
    { v: 'q0', label: 'Last 90 days', r: { from: addDays(t, -89), to: t } }, { v: 'q1', label: '90 days before', r: { from: addDays(t, -179), to: addDays(t, -90) } },
    { v: 'y1', label: 'Same 90 days last year', r: { from: addDays(t, -454), to: addDays(t, -365) } },
    ...cycles.map((x) => ({ v: x.id, label: x.name, r: { from: x.start, to: x.end } })),
  ];
  const [a, setA] = useState('q0');
  const [z, setZ] = useState('q1');
  const A = opts.find((o) => o.v === a) ?? opts[0];
  const Z = opts.find((o) => o.v === z) ?? opts[1];
  const x = periodStats(d.sets, d.ex, A.r);
  const y = periodStats(d.sets, d.ex, Z.r);
  const rows: [string, string, string, number | null][] = [
    ['Sessions', String(x.sessions), String(y.sessions), y.sessions ? x.sessions / y.sessions - 1 : null],
    ['Working sets', String(x.sets), String(y.sets), y.sets ? x.sets / y.sets - 1 : null],
    [`Volume (${u})`, fmtBig(x.kg, u), fmtBig(y.kg, u), y.kg ? x.kg / y.kg - 1 : null],
    ['Average RPE', x.rpe === null ? '–' : String(r1(x.rpe)), y.rpe === null ? '–' : String(r1(y.rpe)), null],
    ...LIFTS.map((l): [string, string, string, number | null] => [`${LIFT_SHORT[l]} estimate`, fmt(x.e1[l], u), fmt(y.e1[l], u), x.e1[l] && y.e1[l] ? x.e1[l]! / y.e1[l]! - 1 : null]),
  ];
  return (
    <View style={{ gap: 14 }}>
      <Head sub="Pick any two periods or training cycles">Compare</Head>
      <T k="strong">First</T>
      <Chips wrap={false} options={opts} value={a} onChange={setA} />
      <T k="strong">Against</T>
      <Chips wrap={false} options={opts} value={z} onChange={setZ} />
      <List>
        <View style={{ flexDirection: 'row', padding: 14, borderBottomWidth: 1, borderColor: c.line }}><T k="label" style={{ flex: 1.3 }} /><T k="label" style={{ flex: 1 }} color={c.orange}>{A.label}</T><T k="label" style={{ flex: 1 }}>{Z.label}</T><T k="label" style={{ width: 54 }} /></View>
        {rows.map(([l, p, q, ch]) => <View key={l} style={{ flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line, alignItems: 'center' }}><T k="small" style={{ flex: 1.3 }}>{l}</T><T k="num" size={19} style={{ flex: 1 }}>{p}</T><T k="num" size={19} style={{ flex: 1 }} color={c.dim}>{q}</T><T k="small" style={{ width: 54, textAlign: 'right' }}>{ch === null ? '' : `${ch >= 0 ? '+' : ''}${Math.round(ch * 100)}%`}</T></View>)}
      </List>
      <T k="label">{A.r.from ? niceDate(A.r.from, true) : ''} to {A.r.to ? niceDate(A.r.to, true) : ''}, against {Z.r.from ? niceDate(Z.r.from, true) : ''} to {Z.r.to ? niceDate(Z.r.to, true) : ''}.</T>
      <Btn small kind="ghost" title="Manage training cycles" onPress={() => go('/cycles')} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}
