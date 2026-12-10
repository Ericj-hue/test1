import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { catColor, ExercisePicker } from '@/components/ExercisePicker';
import { LineChart } from '@/components/charts';
import { NumField } from '@/components/ProfileForm';
import { Bar, Btn, Chips, confirm, Empty, Field, go, Grid, Head, IconBtn, List, Note, Panel, Row, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { addDays, adherence, BLOCK_LABEL, byLift, checkProgram, currentWeek, DAYS, duplicateProgram, e1Series, effectivePct, fmt, fmtBig, fromKg, KIND_LABEL, LIFT_NAME, LIFT_SHORT, LIFTS, makeBlock, makeId, niceDate, plannedLoad, scaledCount, SET_KINDS, schedule, toKg, totalWeeks, validYmd, weekInfo, weekOf, ymd, type BlockKind, type LoadType, type PlannedSet, type Program, type ProgramDay, type ProgramExercise, nowMs } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { beginDay } from '@/store/actions';
import { syncReminders } from '@/services/notify';
import { c, LIFT_COLOR, LIFT_TEXT } from '@/theme';

const SPLITS = ['Powerlifting split', 'Full body', 'Upper / lower', 'Push / pull / legs', 'Custom'];

export default function ProgramScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const u = useUnit();
  const p = d.db.programs[id];
  const [tab, setTab] = useState<'plan' | 'days' | 'blocks' | 'report'>('plan');
  const [week, setWeek] = useState<number | null>(null);
  const [start, setStart] = useState(false);
  if (!p) return <Screen title="Not found"><Empty icon="list" title="This program is gone" text="It was deleted." action="Programs" onPress={() => router.replace('/programs')} /></Screen>;
  const up = (x: Partial<Program>) => get().patch('programs', p.id, x);
  const probs = checkProgram(p, d.ex);
  const cw = currentWeek(p, ymd(d.now));
  const w = week ?? cw ?? 0;
  const info = weekInfo(p, w);
  const ad = adherence(p, Object.values(d.db.workouts));
  const sched = schedule(p, Object.values(d.db.workouts), p.startDate ? addDays(p.startDate, w * 7) : undefined, 7);
  return (
    <Screen title={p.name} sub={`${p.split}, ${p.days.length} days a week, ${totalWeeks(p)} weeks`} tint={c.orange} right={p.active ? <Tag color={c.orange}>Active</Tag> : undefined}>
      <Chips wrap={false} options={[{ v: 'plan', label: 'Week plan' }, { v: 'days', label: 'Edit days' }, { v: 'blocks', label: 'Blocks and maxes' }, { v: 'report', label: 'Report' }]} value={tab} onChange={setTab} />
      {probs.length && tab !== 'report' ? <Note tone="warn" title="Before you start">{probs.join(' ')}</Note> : null}
      {tab === 'plan' ? (
        <>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
              <IconBtn name="back" label="Week before" disabled={w <= 0} onPress={() => setWeek(w - 1)} />
              <View style={{ flex: 1, alignItems: 'center' }}><T k="h2">Week {w + 1}{cw === w ? ', now' : ''}</T><T k="small">{info.block ? `${info.block.name}, week ${info.weekInBlock + 1} of ${info.block.weeks}` : ''}</T></View>
              <IconBtn name="next" label="Week after" disabled={w >= totalWeeks(p) - 1} onPress={() => setWeek(w + 1)} />
            </View>
            <Bar value={(w + 1) / totalWeeks(p)} label={`Week ${w + 1} of ${totalWeeks(p)}`} />
          </View>
          {p.days.map((day) => {
            const s = sched.find((x) => x.day.id === day.id);
            return (
              <Panel key={day.id} accent={s?.done ? c.good : c.orange} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}><T k="h3">{day.name}</T><T k="label">{day.weekday !== undefined ? DAYS[day.weekday] : 'Any day'}{s ? `, ${niceDate(s.date)}` : ''}</T></View>
                  {s?.done ? <Btn small kind="ghost" title="View" onPress={() => go(`/session/${s.done!.id}`)} /> : <Btn small title="Start" disabled={probs.some((x) => /needs an exercise/.test(x))} onPress={() => go(`/workout/${beginDay(p, day, w)}`)} />}
                </View>
                {day.exercises.map((x) => (
                  <View key={x.id} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 7 }}>
                    <T k="strong" color={catColor(d.ex[x.exerciseId])}>{d.ex[x.exerciseId]?.name ?? 'Removed'}{x.superset ? `  (superset ${x.superset})` : ''}</T>
                    {x.sets.map((q) => {
                      const l = plannedLoad(p, d.ex[x.exerciseId], q, info, d.cfg);
                      return <T key={q.id} k="small">{KIND_LABEL[q.kind]}: {scaledCount(q, info)} × {q.reps}{l.kg ? <T k="small" color={c.text}> at {fmt(l.kg, u)}</T> : ''}, {l.label}, {q.rest} s rest</T>;
                    })}
                  </View>
                ))}
              </Panel>
            );
          })}
          {!p.days.length ? <Empty icon="calendar" title="No days yet" text="Add training days to build your week." action="Add days" onPress={() => setTab('days')} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {p.active ? <Btn title="Stop program" kind="ghost" onPress={() => void confirm('Stop this program?', 'Your sessions stay in your history. You can restart it later.', 'Stop').then((ok) => { if (ok) { up({ active: false, endedDate: ymd(nowMs()) }); void syncReminders(); } })} /> : <Btn title={p.startDate ? 'Restart program' : 'Start program'} icon="play" disabled={probs.length > 0} onPress={() => setStart(true)} />}
            <Btn title="Duplicate" icon="copy" kind="ghost" onPress={() => { const n = duplicateProgram(p); get().put('programs', n); go(`/program/${n.id}`); toast('Copied'); }} />
            <Btn title="Delete" icon="trash" kind="danger" onPress={() => void confirm('Delete program?', 'Sessions you logged with it are kept.', 'Delete', true).then((ok) => { if (ok) { get().remove('programs', p.id); void syncReminders(); router.replace('/programs'); } })} />
          </View>
        </>
      ) : tab === 'days' ? <Days p={p} up={up} /> : tab === 'blocks' ? <Blocks p={p} up={up} /> : (
        <>
          <Grid min={130} cells={[
            { label: 'Sessions', value: `${ad.done}${ad.planned ? `/${ad.planned}` : ''}`, sub: ad.planned ? `${Math.round((ad.done / ad.planned) * 100)}% of planned so far` : 'Not started' },
            { label: 'Working sets', value: ad.plannedSets ? `${ad.sets}/${ad.plannedSets}` : String(ad.sets), sub: 'done of planned' },
            { label: `Volume (${u})`, value: fmtBig(ad.kg, u), sub: ad.plannedKg ? `${Math.round((ad.kg / ad.plannedKg) * 100)}% of planned` : undefined },
            { label: 'Dates', value: p.startDate ? niceDate(p.startDate) : '–', sub: p.endedDate ? `to ${niceDate(p.endedDate)}` : p.active ? 'running' : undefined },
          ]} />
          <View><Head sub="Best estimate each week while on this program">Strength through the program</Head><Panel><LineChart unit={u} series={LIFTS.map((l) => ({ id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: e1Series(d.sets.filter((s) => s.workout.programId === p.id).filter(byLift(d.ex, l, true)), 'week').map((q) => ({ ...q, y: fromKg(q.y, u) })) }))} /></Panel></View>
          <List>{Object.values(d.db.workouts).filter((x) => x.programId === p.id && x.status === 'done').sort((a, b) => b.startedAt - a.startedAt).slice(0, 40).map((x, i, a) => <Row key={x.id} title={`Week ${(x.week ?? 0) + 1}: ${x.name}`} sub={`${niceDate(x.startedAt, true)}, ${x.exercises.reduce((n, e) => n + e.sets.filter((s) => s.kind !== 'warmup').length, 0)} of ${x.plan?.reduce((n, e) => n + e.sets, 0) ?? '–'} sets`} onPress={() => go(`/session/${x.id}`)} last={i === a.length - 1} />)}</List>
        </>
      )}
      {start ? <StartSheet p={p} onClose={() => setStart(false)} /> : null}
    </Screen>
  );
}

function StartSheet({ p, onClose }: { p: Program; onClose: () => void }) {
  const [date, setDate] = useState(weekOf(nowMs()));
  const ok = validYmd(date);
  return (
    <Sheet open onClose={onClose} title="Start program" footer={<Btn title="Start" disabled={!ok} onPress={() => {
      for (const o of Object.values(get().db.programs)) if (o.active) get().put('programs', { ...o, active: false, endedDate: ymd(nowMs()) });
      const monday = weekOf(date);
      get().put('programs', { ...p, active: true, startDate: monday, endedDate: undefined });
      get().put('cycles', { id: `cy-${p.id}-${monday}`, modifiedAt: 0, name: p.name, kind: 'custom', start: monday, end: addDays(monday, totalWeeks(p) * 7 - 1), programId: p.id });
      void syncReminders();
      onClose();
      toast('Program started');
    }} />}>
      <T k="body">Week 1 begins on the Monday of the date you choose. Any other active program is stopped.</T>
      <Chips options={[{ v: weekOf(nowMs()), label: 'This week' }, { v: addDays(weekOf(nowMs()), 7), label: 'Next week' }]} value={date} onChange={setDate} />
      <Field label="Or a date" value={date} onChange={setDate} error={ok ? null : 'YYYY-MM-DD'} />
    </Sheet>
  );
}

function Blocks({ p, up }: { p: Program; up: (x: Partial<Program>) => void }) {
  const u = useUnit();
  const patch = (i: number, x: object) => up({ blocks: p.blocks.map((b, k) => (k === i ? { ...b, ...x } : b)) });
  const move = (i: number, by: number) => {
    const n = [...p.blocks];
    const [b] = n.splice(i, 1);
    n.splice(i + by, 0, b);
    up({ blocks: n });
  };
  return (
    <>
      <Field label="Name" value={p.name} onChange={(name) => up({ name })} max={50} />
      <View style={{ gap: 8 }}><T k="strong">Split</T><Chips options={SPLITS.map((v) => ({ v, label: v }))} value={p.split} onChange={(split) => up({ split })} /></View>
      <View>
        <Head sub="Percentages are taken from these. 85–92% of a true max is usual.">Training maxes</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{LIFTS.map((l) => <View key={`${l}${u}`} style={{ flexGrow: 1, flexBasis: 130 }}><NumField label={LIFT_NAME[l]} value={p.trainingMax[l] ? fromKg(p.trainingMax[l]!, u) : undefined} lo={u === 'kg' ? 10 : 22} hi={u === 'kg' ? 600 : 1320} suffix={u} onChange={(n) => up({ trainingMax: { ...p.trainingMax, [l]: n ? toKg(n, u) : undefined } })} /></View>)}</View>
        <View style={{ gap: 8, marginTop: 12 }}><T k="strong">Round weights to</T><Chips options={(u === 'kg' ? [0.5, 1, 1.25, 2.5, 5] : [2.5, 5, 10]).map((n) => ({ v: toKg(n, u), label: `${n} ${u}` }))} value={p.rounding} onChange={(rounding) => up({ rounding })} /></View>
      </View>
      <View>
        <Head sub="Each block shifts every percentage and raises it weekly">Blocks</Head>
        <View style={{ gap: 12 }}>
          {p.blocks.map((b, i) => (
            <Panel key={b.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}><T k="h3">{b.name}</T><T k="label">80% becomes {effectivePct(80, { week: 0, block: b, weekInBlock: 0 })}%{b.weeks > 1 && b.step ? `, rising to ${effectivePct(80, { week: 0, block: b, weekInBlock: b.weeks - 1 })}%` : ''}</T></View>
                <IconBtn name="up" label="Move up" disabled={!i} onPress={() => move(i, -1)} />
                <IconBtn name="down" label="Move down" disabled={i === p.blocks.length - 1} onPress={() => move(i, 1)} />
                <IconBtn name="trash" label="Remove block" color={c.mute} onPress={() => up({ blocks: p.blocks.filter((x) => x.id !== b.id) })} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <View style={{ flexGrow: 1, flexBasis: 80 }}><NumField label="Weeks" value={b.weeks} lo={1} hi={16} onChange={(n) => n && patch(i, { weeks: Math.round(n) })} /></View>
                <View style={{ flexGrow: 1, flexBasis: 100 }}><NumField label="Sets ×" value={b.setScale} lo={0.2} hi={2} onChange={(n) => n && patch(i, { setScale: n })} /></View>
                <View style={{ flexGrow: 1, flexBasis: 100 }}><NumField label="Weekly rise (%)" value={b.step} lo={0} hi={6} onChange={(n) => patch(i, { step: n ?? 0 })} /></View>
              </View>
              <T k="label">Shift ({b.shift > 0 ? '+' : ''}{b.shift} points)</T>
              <Chips wrap={false} options={[-15, -10, -8, -5, -4, 0, 4, 5, 8, 10].map((v) => ({ v, label: `${v > 0 ? '+' : ''}${v}` }))} value={b.shift} onChange={(shift) => patch(i, { shift })} />
            </Panel>
          ))}
        </View>
        <T k="strong" style={{ marginTop: 12, marginBottom: 8 }}>Add a block</T>
        <Chips options={(Object.keys(BLOCK_LABEL) as BlockKind[]).map((v) => ({ v, label: BLOCK_LABEL[v] }))} value={undefined} onChange={(k) => up({ blocks: [...p.blocks, makeBlock(k)] })} />
      </View>
      <Field label="Notes" value={p.notes ?? ''} onChange={(notes) => up({ notes })} multiline />
    </>
  );
}

function Days({ p, up }: { p: Program; up: (x: Partial<Program>) => void }) {
  const d = useData();
  const [pick, setPick] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ day: string; x: string } | null>(null);
  const days = (f: (x: ProgramDay) => ProgramDay, id: string) => up({ days: p.days.map((x) => (x.id === id ? f(x) : x)) });
  const move = <X,>(a: X[], i: number, by: number): X[] => {
    const n = [...a];
    const [x] = n.splice(i, 1);
    n.splice(i + by, 0, x);
    return n;
  };
  const hit = edit ? p.days.find((x) => x.id === edit.day)?.exercises.find((x) => x.id === edit.x) : undefined;
  return (
    <>
      {p.days.map((day, i) => (
        <Panel key={day.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            <Field style={{ flex: 1 }} label={`Day ${i + 1}`} value={day.name} onChange={(name) => days((x) => ({ ...x, name }), day.id)} max={40} />
            <IconBtn name="up" label="Move day up" disabled={!i} onPress={() => up({ days: move(p.days, i, -1) })} />
            <IconBtn name="down" label="Move day down" disabled={i === p.days.length - 1} onPress={() => up({ days: move(p.days, i, 1) })} />
            <IconBtn name="trash" label="Delete day" color={c.mute} onPress={() => void confirm(`Delete ${day.name}?`, undefined, 'Delete', true).then((ok) => ok && up({ days: p.days.filter((x) => x.id !== day.id) }))} />
          </View>
          <Chips wrap={false} options={DAYS.map((label, v) => ({ v, label }))} value={day.weekday} onChange={(weekday) => days((x) => ({ ...x, weekday: x.weekday === weekday ? undefined : weekday }), day.id)} />
          {day.exercises.map((x, k) => (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: c.line }}>
              <View style={{ flex: 1 }}><Row title={d.ex[x.exerciseId]?.name ?? 'Removed'} sub={x.sets.map((s) => `${s.count}×${s.reps}${s.load === 'pct' ? ` @${s.value}%` : s.load === 'rpe' ? ` @RPE ${s.value}` : s.load === 'rir' ? `, ${s.value} left` : s.load === 'kg' ? ` @${s.value} kg` : ''}`).join(' + ')} color={catColor(d.ex[x.exerciseId])} onPress={() => setEdit({ day: day.id, x: x.id })} last /></View>
              <IconBtn name="up" label="Move up" disabled={!k} onPress={() => days((y) => ({ ...y, exercises: move(y.exercises, k, -1) }), day.id)} />
              <IconBtn name="trash" label="Remove" color={c.mute} onPress={() => days((y) => ({ ...y, exercises: y.exercises.filter((q) => q.id !== x.id) }), day.id)} />
            </View>
          ))}
          <Btn small kind="ghost" icon="plus" title="Add exercise" onPress={() => setPick(day.id)} />
        </Panel>
      ))}
      <Btn title="Add training day" icon="plus" disabled={p.days.length >= 7} onPress={() => up({ days: [...p.days, { id: makeId(), name: `Day ${p.days.length + 1}`, exercises: [] }] })} />
      {pick ? <ExercisePicker open onClose={() => setPick(null)} onPick={(exerciseId) => {
        const main = d.ex[exerciseId]?.category !== 'accessory';
        days((y) => ({ ...y, exercises: [...y.exercises, { id: makeId(), exerciseId, sets: [{ id: makeId(), kind: 'working', count: 3, reps: main ? 5 : 10, load: main ? 'pct' : 'rir', value: main ? 75 : 2, rest: main ? 180 : 90 }] }] }), pick);
        setPick(null);
      }} /> : null}
      {hit && edit ? <ExSheet x={hit} name={d.ex[hit.exerciseId]?.name ?? ''} onClose={() => setEdit(null)} onChange={(n) => days((y) => ({ ...y, exercises: y.exercises.map((q) => (q.id === n.id ? n : q)) }), edit.day)} accessory={d.ex[hit.exerciseId]?.category === 'accessory'} /> : null}
    </>
  );
}
function ExSheet({ x, name, accessory, onClose, onChange }: { x: ProgramExercise; name: string; accessory: boolean; onClose: () => void; onChange: (x: ProgramExercise) => void }) {
  const set = (i: number, q: Partial<PlannedSet>) => onChange({ ...x, sets: x.sets.map((s, k) => (k === i ? { ...s, ...q } : s)) });
  const loads: { v: LoadType; label: string }[] = [...(accessory ? [] : [{ v: 'pct' as const, label: '% of max' }]), { v: 'rpe', label: 'RPE' }, { v: 'rir', label: 'In reserve' }, { v: 'kg', label: 'Fixed kg' }, { v: 'free', label: 'Open' }];
  const base: Record<LoadType, number> = { pct: 75, rpe: 8, rir: 2, kg: 60, free: 0 };
  return (
    <Sheet open onClose={onClose} title={name} footer={<Btn title="Done" onPress={onClose} />}>
      {x.sets.map((s, i) => (
        <Panel key={s.id} raised style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><T k="strong" style={{ flex: 1 }}>Group {i + 1}</T><IconBtn name="trash" label="Remove group" color={c.mute} disabled={x.sets.length === 1} onPress={() => onChange({ ...x, sets: x.sets.filter((q) => q.id !== s.id) })} /></View>
          <Chips wrap={false} options={SET_KINDS.map((v) => ({ v, label: KIND_LABEL[v] }))} value={s.kind} onChange={(kind) => set(i, { kind })} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><NumField label="Sets" value={s.count} lo={1} hi={20} onChange={(n) => n && set(i, { count: Math.round(n) })} /></View>
            <View style={{ flex: 1 }}><NumField label="Reps" value={s.reps} lo={1} hi={50} onChange={(n) => n && set(i, { reps: Math.round(n) })} /></View>
            <View style={{ flex: 1 }}><NumField label="Rest (s)" value={s.rest} lo={0} hi={900} onChange={(n) => set(i, { rest: Math.round(n ?? 0) })} /></View>
          </View>
          <Chips wrap={false} options={loads} value={s.load} onChange={(load) => set(i, { load, value: base[load] })} />
          {s.load !== 'free' ? <NumField key={s.load} label={{ pct: 'Percent of training max', rpe: 'RPE', rir: 'Reps in reserve', kg: 'Weight (kg)', free: '' }[s.load]} value={s.value} lo={s.load === 'pct' ? 20 : s.load === 'rpe' ? 4 : s.load === 'rir' ? 0 : 1} hi={s.load === 'pct' ? 105 : s.load === 'kg' ? 600 : 10} onChange={(n) => n !== undefined && set(i, { value: n })} /> : null}
        </Panel>
      ))}
      <Btn small kind="ghost" icon="plus" title="Add set group" onPress={() => onChange({ ...x, sets: [...x.sets, { ...x.sets[x.sets.length - 1], id: makeId(), kind: 'backoff' }] })} />
      <T k="strong">Superset</T>
      <Chips options={[{ v: '', label: 'None' }, ...['A', 'B', 'C'].map((v) => ({ v, label: v }))]} value={x.superset ?? ''} onChange={(v) => onChange({ ...x, superset: v || undefined })} />
      <Field label="Note" value={x.note ?? ''} onChange={(note) => onChange({ ...x, note: note || undefined })} placeholder="Cue shown in the session" />
      <T k="label" color={LIFT_TEXT.deadlift}>{accessory ? 'Percentages need a squat, bench or deadlift movement.' : ''}</T>
    </Sheet>
  );
}
