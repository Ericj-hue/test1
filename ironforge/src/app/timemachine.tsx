import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { recordTitle } from '@/components/Celebration';
import { sessionLine, sessionSets, volumeText } from '@/components/session';
import { Bar, Btn, Chips, Empty, go, Grid, Head, IconBtn, List, Panel, Row, Screen, T } from '@/components/ui';
import { addDays, adherence, DAYS, fmt, fmtBig, inRange, LIFT_SHORT, LIFTS, MONTHS, niceDate, periodStats, r1, weekdayOf, weekOf, ymd } from '@/engine';
import { useData, useUnit } from '@/store';
import { doneWorkouts } from '@/store/actions';
import { c, LIFT_TEXT } from '@/theme';

type Kind = 'workout' | 'week' | 'month' | 'block' | 'meet';

/** Last day of a 'YYYY-MM' month. */
function monthEnd(k: string): string {
  const [y, m] = k.split('-').map(Number);
  return addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1);
}

export default function TimeMachine() {
  const d = useData();
  const u = useUnit();
  const [kind, setKind] = useState<Kind>('week');
  const [i, setI] = useState(0);
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState(false);
  const all = doneWorkouts(d.db);
  const spans: { label: string; from: string; to: string; programId?: string; workoutId?: string }[] =
    kind === 'workout' ? all.map((w) => ({ label: `${w.name}, ${niceDate(w.startedAt, true)}`, from: ymd(w.startedAt), to: ymd(w.startedAt), workoutId: w.id }))
      : kind === 'week' ? [...new Set(all.map((w) => weekOf(w.startedAt)))].map((k) => ({ label: `Week of ${niceDate(k, true)}`, from: k, to: addDays(k, 6) }))
        : kind === 'month' ? [...new Set(all.map((w) => ymd(w.startedAt).slice(0, 7)))].map((k) => ({ label: `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`, from: `${k}-01`, to: monthEnd(k) }))
          : kind === 'block' ? [...Object.values(d.db.cycles)].sort((a, b) => b.start.localeCompare(a.start)).map((x) => ({ label: x.name, from: x.start, to: x.end, programId: x.programId }))
            : Object.values(d.db.competitions).sort((a, b) => b.date.localeCompare(a.date)).map((m) => ({ label: `Preparing for ${m.name}`, from: addDays(m.date, -84), to: m.date }));
  const k = Math.min(i, Math.max(0, spans.length - 1));
  const s = spans[k];
  const ws = s ? all.filter((w) => (s.workoutId ? w.id === s.workoutId : inRange(ymd(w.startedAt), s))).reverse() : [];
  const n = Math.min(step, Math.max(0, ws.length - 1));
  const cur = ws[n];
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => setStep((x) => {
      if (x + 1 >= ws.length) {
        setPlay(false);
        return x;
      }
      return x + 1;
    }), 1400);
    return () => clearInterval(t);
  }, [play, ws.length]);
  const choose = (f: () => void) => {
    f();
    setStep(0);
    setPlay(false);
  };
  const upto = cur ? { from: s.from, to: ymd(cur.startedAt) } : {};
  const st = s ? periodStats(d.sets, d.ex, upto) : null;
  const recs = s ? d.records.events.filter((e) => inRange(e.date, s)) : [];
  const prog = s?.programId ? d.db.programs[s.programId] : undefined;
  const ad = prog ? adherence(prog, Object.values(d.db.workouts), s.to < ymd(d.now) ? s.to : ymd(d.now)) : null;
  const plan = cur?.plan?.reduce((a, x) => a + x.sets, 0);
  return (
    <Screen title="Time machine" sub="Replay past training as it happened." art={art.train} narrow>
      <Chips wrap={false} options={[{ v: 'workout', label: 'Workout' }, { v: 'week', label: 'Week' }, { v: 'month', label: 'Month' }, { v: 'block', label: 'Training block' }, { v: 'meet', label: 'Meet prep' }]} value={kind} onChange={(v) => choose(() => { setKind(v); setI(0); })} />
      {!s ? <Empty icon="undo" title="Nothing to replay" text={kind === 'block' ? 'Start a program or add a training cycle first.' : kind === 'meet' ? 'Add a competition first.' : 'Finish a session first.'} /> : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconBtn name="back" label="Earlier" disabled={k >= spans.length - 1} onPress={() => choose(() => setI(k + 1))} />
            <View style={{ flex: 1 }}><T k="h2" center>{s.label}</T><T k="label" center>{niceDate(s.from)} to {niceDate(s.to)}</T></View>
            <IconBtn name="next" label="Later" disabled={k <= 0} onPress={() => choose(() => setI(k - 1))} />
          </View>
          {cur && st ? (
            <>
              <Panel accent={c.orange} style={{ gap: 10 }}>
                <T k="label">{DAYS[weekdayOf(cur.startedAt)]} {niceDate(cur.startedAt, true)}, session {n + 1} of {ws.length}</T>
                <T k="h1" style={{ fontSize: 30, lineHeight: 32 }}>{cur.name}</T>
                <T k="small">{sessionLine(cur, d.ex, u)}</T>
                <T k="small">{sessionSets(cur).length}{plan ? ` of ${plan} planned` : ''} sets, {volumeText(cur, u)}</T>
                <Bar value={(n + 1) / ws.length} />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Btn small kind="ghost" icon="back" title="Back" disabled={!n} onPress={() => setStep(n - 1)} />
                  <Btn small title={play ? 'Pause' : 'Play'} icon={play ? 'pause' : 'play'} disabled={ws.length < 2} onPress={() => { if (!play && n >= ws.length - 1) setStep(0); setPlay(!play); }} />
                  <Btn small kind="ghost" icon="next" title="Next" disabled={n >= ws.length - 1} onPress={() => setStep(n + 1)} />
                  <Btn small kind="ghost" title="Open session" onPress={() => go(`/session/${cur.id}`)} />
                </View>
              </Panel>
              <View><Head sub="Running total up to this session">So far</Head><Grid min={105} cells={[{ label: 'Sessions', value: String(st.sessions) }, { label: 'Sets', value: String(st.sets) }, { label: `Volume (${u})`, value: fmtBig(st.kg, u) }, { label: 'Average RPE', value: st.rpe === null ? '–' : String(r1(st.rpe)) }, ...LIFTS.map((l) => ({ label: `${LIFT_SHORT[l]} estimate`, value: fmt(st.e1[l], u), color: LIFT_TEXT[l] }))]} /></View>
            </>
          ) : <Empty icon="train" title="No sessions here" text="Nothing was logged in this period." />}
          {ad ? <View><Head>Planned and done</Head><Grid min={120} cells={[{ label: 'Sessions', value: `${ad.done}/${ad.planned}` }, { label: 'Sets', value: `${ad.sets}/${ad.plannedSets}` }, { label: `Volume (${u})`, value: fmtBig(ad.kg, u), sub: `planned ${fmtBig(ad.plannedKg, u)}` }]} /></View> : null}
          {recs.length ? <View><Head>Records in this period</Head><List>{recs.map((e, q) => <Row key={e.id} title={recordTitle(e)} sub={niceDate(e.date)} right={<T k="num" size={20}>{fmt(e.kg, u)}</T>} last={q === recs.length - 1} />)}</List></View> : null}
        </>
      )}
    </Screen>
  );
}
