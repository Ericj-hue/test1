import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExercisePicker, catColor } from '@/components/ExercisePicker';
import { NumField } from '@/components/ProfileForm';
import { Icon } from '@/components/Icon';
import { Btn, Chips, confirm, Empty, Field, go, IconBtn, parseNum, Screen, Sheet, T, Tag, toast, ToggleRow } from '@/components/ui';
import { BUILT_IN_RACKS, clock, DEFAULT_MAIN, fmt, fromKg, GEAR_LABEL, KIND_LABEL, loadBar, makeId, previousSession, r1, SET_KINDS, smallestStep, suggestWeight, toKg, warmups, type Exercise, type Gear, type Rack, type SetEntry, type Technique, type Workout, type WorkoutExercise, nowMs } from '@/engine';
import { haptic, sound } from '@/services/feedback';
import { get, useData, usePrefs, useUnit } from '@/store';
import { completeSet, finishWorkout, startRest, stopRest, updateSet, useFlow } from '@/store/actions';
import { alpha, c, font, tabular, useLayout } from '@/theme';

/** The rack marked in use, else the default for the unit (your edited copy if there is one). */
export const activeRack = (): Rack => {
  const { racks, prefs } = get().db;
  const id = prefs.me.unit === 'lb' ? 'lb' : 'gym';
  return Object.values(racks).find((x) => x.active) ?? racks[id] ?? BUILT_IN_RACKS.find((b) => b.id === id) ?? BUILT_IN_RACKS[0];
};

function save(w: Workout, f: (x: WorkoutExercise[]) => WorkoutExercise[]) {
  get().put('workouts', { ...w, exercises: f(w.exercises) });
}
const patchEx = (w: Workout, xid: string, p: Partial<WorkoutExercise>) => save(w, (l) => l.map((x) => (x.id === xid ? { ...x, ...p } : x)));

/** The order sets are done in: supersets alternate. */
function order(w: Workout): { x: WorkoutExercise; s: SetEntry; i: number }[] {
  const out: { x: WorkoutExercise; s: SetEntry; i: number }[] = [];
  const seen = new Set<string>();
  for (const x of w.exercises) {
    if (seen.has(x.id)) continue;
    const group = x.superset ? w.exercises.filter((e) => e.superset === x.superset) : [x];
    group.forEach((g) => seen.add(g.id));
    const most = Math.max(...group.map((g) => g.sets.length));
    for (let i = 0; i < most; i++) for (const g of group) if (g.sets[i]) out.push({ x: g, s: g.sets[i], i });
  }
  return out;
}

function Elapsed({ from }: { from: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <T k="label" color={c.silver} style={tabular}>{clock((nowMs() - from) / 1000)}</T>;
}

function RestBar() {
  const { restUntil, restTotal } = useFlow();
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!restUntil) return;
    let rang = false;
    const tick = () => {
      const s = (restUntil - nowMs()) / 1000;
      setLeft(s);
      if (s <= 0 && !rang) {
        rang = true;
        if (s > -5) {
          sound('rest');
          haptic('success');
        }
        setTimeout(() => useFlow.getState().restUntil === restUntil && stopRest(), 4000);
      }
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [restUntil]);
  if (!restUntil) return null;
  const over = left <= 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }} accessibilityLabel={`Rest ${clock(left)}`}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 3, backgroundColor: c.line }}><View style={{ height: 3, width: `${Math.max(0, Math.min(1, left / restTotal)) * 100}%`, backgroundColor: over ? c.good : c.orange }} /></View>
      <Icon name="timer" size={18} color={over ? c.good : c.orange} />
      <T style={{ fontFamily: font.black, fontSize: 26, color: over ? c.good : c.text, flex: 1, ...tabular }}>{over ? 'Go' : clock(Math.ceil(left))}</T>
      <Btn small kind="ghost" title="-15" onPress={() => startRest(Math.max(1, left - 15))} />
      <Btn small kind="ghost" title="+30" onPress={() => startRest(Math.max(0, left) + 30)} />
      <Btn small kind="ghost" title="Skip" onPress={stopRest} />
    </View>
  );
}

/** A number with large steppers. Tap the number to type. */
function Stepper({ value, onChange, step, suffix, label, int, width }: { value: number; onChange: (n: number) => void; step: number; suffix: string; label: string; int?: boolean; width: number }) {
  const [text, setText] = useState<string | null>(null);
  const hold = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const cur = useRef(value);
  useEffect(() => {
    cur.current = value;
  }, [value]);
  const bump = (by: number) => {
    haptic('light');
    const n = Math.max(0, int ? cur.current + by : r1((cur.current + by) * 10) / 10);
    cur.current = n;
    onChange(n);
  };
  const press = (by: number) => ({
    onPress: () => bump(by),
    onLongPress: () => {
      hold.current = setInterval(() => bump(by), 110);
    },
    onPressOut: () => clearInterval(hold.current),
  });
  const btn = (by: number, name: 'minus' | 'plus') => (
    <Pressable {...press(by)} accessibilityRole="button" accessibilityLabel={`${by > 0 ? 'More' : 'Less'} ${label}`} style={({ pressed }) => ({ width, height: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? '#3A3D45' : c.raised })}>
      <Icon name={name} size={22} color={c.text} width={2.4} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', borderRadius: 4, borderWidth: 1, borderColor: c.lineStrong, overflow: 'hidden', backgroundColor: c.bg2 }}>
      {btn(-step, 'minus')}
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {text === null ? (
          <Pressable onPress={() => setText(value ? String(value) : '')} accessibilityRole="button" accessibilityLabel={`${label} ${value} ${suffix}, tap to type`} style={{ alignItems: 'center', justifyContent: 'center', height: 60 }}>
            <T style={{ fontFamily: font.black, fontSize: 30, lineHeight: 31, ...tabular }} numberOfLines={1} adjustsFontSizeToFit>{value}</T>
            <T k="label" style={{ fontSize: 11.5, lineHeight: 13 }}>{suffix}</T>
          </Pressable>
        ) : (
          <Field
            value={text} numeric autoFocus
            onChange={(s) => {
              setText(s);
              const n = parseNum(s);
              if (n !== undefined) onChange(int ? Math.round(n) : n);
            }}
            onBlur={() => setText(null)} placeholder={label}
          />
        )}
      </View>
      {btn(step, 'plus')}
    </View>
  );
}

const summary = (s: SetEntry, u: 'kg' | 'lb') => `${fmt(s.kg, u, false)} × ${s.reps}${s.rpe ? ` @${s.rpe}` : s.rir !== undefined ? ` (${s.rir} left)` : ''}`;

const SetRow = memo(function SetRow({ s, i, on, u, onPress, onCheck, prev }: { s: SetEntry; i: number; on: boolean; u: 'kg' | 'lb'; onPress: () => void; onCheck: () => void; prev?: SetEntry }) {
  const kc = s.kind === 'warmup' ? c.mute : s.kind === 'top' ? c.orange : s.kind === 'failure' ? c.bad : s.kind === 'backoff' ? '#7DB2FF' : c.silver;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? alpha(c.orange, 0.1) : 'transparent', borderLeftWidth: 3, borderColor: on ? c.orange : 'transparent' }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Set ${i + 1}, ${KIND_LABEL[s.kind]}, ${s.kg} by ${s.reps}${s.done ? ', done' : ''}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: 11, gap: 10 }}>
        <T k="num" size={17} color={kc} style={{ width: 26 }}>{s.kind === 'warmup' ? 'W' : s.kind === 'top' ? 'T' : s.kind === 'backoff' ? 'B' : s.kind === 'failure' ? 'F' : i + 1}</T>
        <T style={{ fontFamily: font.head, fontSize: 21, minWidth: 106, color: s.missed ? c.bad : s.done ? c.text : c.dim, textDecorationLine: s.missed ? 'line-through' : 'none', ...tabular }}>{s.kg ? fmt(s.kg, u, false) : '–'} × {s.reps || '–'}</T>
        <T k="small" style={{ flex: 1 }} numberOfLines={1}>{s.rpe ? `RPE ${s.rpe}` : s.rir !== undefined ? `${s.rir} in reserve` : s.target?.rpe ? `Aim RPE ${s.target.rpe}` : prev ? `Last ${summary(prev, u)}` : ''}</T>
        {s.videoId ? <Icon name="video" size={15} color={c.mute} /> : null}
        {s.notes ? <Icon name="edit" size={14} color={c.mute} /> : null}
      </Pressable>
      <Pressable onPress={onCheck} accessibilityRole="checkbox" aria-checked={s.done} accessibilityLabel={`Set ${i + 1} done`} hitSlop={4} style={{ width: 54, height: 50, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 30, height: 30, borderRadius: 4, borderWidth: 1.5, borderColor: s.done ? (s.missed ? c.bad : c.good) : c.lineStrong, backgroundColor: s.done ? (s.missed ? c.bad : c.good) : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{s.done ? <Icon name={s.missed ? 'close' : 'check'} size={18} color="#06130A" width={3} /> : null}</View>
      </Pressable>
    </View>
  );
});

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const w = d.db.workouts[id];
  const ins = useSafeAreaInsets();
  const { wide, width } = useLayout();
  const u = useUnit();
  const [sel, setSel] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | { replace?: string }>(null);
  const [setMenu, setSetMenu] = useState<string | null>(null);
  const [exMenu, setExMenu] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  useKeepAwake();
  const blocked = useFlow((f) => f.blocked);
  useEffect(() => {
    if (!blocked || blocked !== id) return;
    useFlow.setState({ blocked: null });
    toast(`${get().db.workouts[id]?.name ?? 'This session'} is still open. Finish or discard it before starting another.`, 'info');
  }, [blocked, id]);

  if (!w) return <Screen title="Session not found"><Empty icon="train" title="This session is gone" text="It was deleted or never saved." action="Back to training" onPress={() => router.replace('/train')} /></Screen>;
  const seq = order(w);
  const cur = seq.find((q) => q.s.id === sel) ?? seq.find((q) => !q.s.done) ?? seq[seq.length - 1];
  const live = w.status === 'active';
  const prevOf = (x: WorkoutExercise) => previousSession(Object.values(d.db.workouts), x.exerciseId, w.startedAt);

  const check = (xid: string, sid: string) => {
    const was = w.exercises.find((x) => x.id === xid)?.sets.find((s) => s.id === sid)?.done;
    const err = completeSet(w.id, xid, sid);
    if (err) return toast(err, 'bad');
    if (!was) {
      const k = seq.findIndex((q) => q.s.id === sid);
      const nx = seq.slice(k + 1).find((q) => !q.s.done) ?? seq.find((q) => !q.s.done && q.s.id !== sid);
      setSel(nx?.s.id ?? null);
    } else setSel(sid);
  };
  const addSet = (x: WorkoutExercise) => {
    const last = x.sets[x.sets.length - 1];
    const prev = prevOf(x)?.sets.filter((s) => s.kind !== 'warmup')[0];
    const s: SetEntry = last ? { id: makeId(), kind: last.kind === 'top' ? 'working' : last.kind, kg: last.kg, reps: last.reps, gear: last.gear, done: false } : { id: makeId(), kind: 'working', kg: prev?.kg ?? 0, reps: prev?.reps ?? 5, gear: prev?.gear, done: false };
    patchEx(w, x.id, { sets: [...x.sets, s] });
    setSel(s.id);
  };
  const addExercise = (exerciseId: string) => {
    if (picker?.replace) {
      patchEx(w, picker.replace, { exerciseId, technique: undefined });
      return setPicker(null);
    }
    const prev = previousSession(Object.values(d.db.workouts), exerciseId, w.startedAt)?.sets.filter((s) => s.kind !== 'warmup') ?? [];
    const base = prev.length ? prev.slice(0, 5) : [{ kg: 0, reps: 5 } as SetEntry];
    const x: WorkoutExercise = { id: makeId(), exerciseId, sets: base.map((s) => ({ id: makeId(), kind: s.kind ?? 'working', kg: s.kg, reps: s.reps, gear: s.gear, done: false })) };
    save(w, (l) => [...l, x]);
    setSel(x.sets[0].id);
    setPicker(null);
  };
  const finish = async () => {
    const open = seq.filter((q) => !q.s.done).length;
    if (open && !(await confirm('Finish session?', `${open} set${open === 1 ? ' is' : 's are'} not ticked and will not be saved.`, 'Finish'))) return;
    const r = finishWorkout(w.id);
    if (!r.ok) return toast(r.error ?? 'Could not finish', 'bad');
    router.replace(`/session/${w.id}`);
  };
  /** A saved session keeps only ticked sets, as Finish does. */
  const done = async () => {
    const open = seq.filter((q) => !q.s.done).length;
    const exercises = w.exercises.map((x) => ({ ...x, sets: x.sets.filter((q) => q.done) })).filter((x) => x.sets.length);
    if (!exercises.length) {
      if (await confirm('Nothing left in this session', 'No sets are ticked. Delete the session?', 'Delete', true)) {
        get().remove('workouts', w.id);
        return router.replace('/train');
      }
      return;
    }
    if (open && !(await confirm('Save changes?', `${open} set${open === 1 ? ' is' : 's are'} not ticked and will be removed.`, 'Save'))) return;
    if (open || exercises.length !== w.exercises.length) get().put('workouts', { ...w, exercises });
    router.replace(`/session/${w.id}`);
  };
  const discard = async () => {
    if (!(await confirm(live ? 'Discard session?' : 'Delete session?', 'This cannot be undone. Records and volume are worked out again without it.', live ? 'Discard' : 'Delete', true))) return;
    stopRest();
    get().remove('workouts', w.id);
    router.replace('/train');
  };
  const setHit = seq.find((q) => q.s.id === setMenu);
  const exHit = w.exercises.find((x) => x.id === exMenu);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: ins.top + 4, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: 1, borderColor: c.line, backgroundColor: c.bg2, minHeight: 56 + ins.top }}>
        <IconBtn name="down" label="Minimise" onPress={() => (router.canGoBack() ? router.back() : router.replace('/train'))} />
        <Pressable style={{ flex: 1 }} onPress={() => setInfo(true)} accessibilityRole="button" accessibilityLabel="Session details">
          <T k="h3" numberOfLines={1}>{w.name}</T>
          {live ? <Elapsed from={w.startedAt} /> : <T k="label">Editing a saved session</T>}
        </Pressable>
        <IconBtn name="plate" label="Plate calculator" onPress={() => go(`/plates?kg=${cur?.s.kg ?? ''}`)} />
        <Btn small title={live ? 'Finish' : 'Done'} onPress={() => void (live ? finish() : done())} />
      </View>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: width < 600 ? 12 : 24, gap: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          {!w.exercises.length ? <Empty icon="train" title="What are you lifting?" text="Add your first exercise. Last time's weights are filled in for you." action="Add exercise" onPress={() => setPicker({})} /> : null}
          {w.exercises.map((x) => {
            const ex = d.ex[x.exerciseId];
            const prev = prevOf(x);
            const pw = prev?.sets ?? [];
            let n = -1;
            return (
              <View key={x.id} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 4, overflow: 'hidden' }}>
                <View style={{ height: 2, width: 44, backgroundColor: catColor(ex) }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14 }}>
                  <View style={{ flex: 1, paddingVertical: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T k="h3" numberOfLines={1} style={{ flexShrink: 1 }}>{ex?.name ?? 'Removed exercise'}</T>{x.superset ? <Tag color={c.orange}>{`Superset ${x.superset}`}</Tag> : null}</View>
                    <T k="label" numberOfLines={1}>{prev ? `Last time: ${pw.filter((s) => s.kind !== 'warmup').slice(0, 3).map((s) => summary(s, u)).join(', ')}` : 'First time logging this'}</T>
                  </View>
                  <IconBtn name="more" label={`Options for ${ex?.name ?? 'exercise'}`} onPress={() => setExMenu(x.id)} />
                </View>
                {x.notes ? <T k="small" style={{ paddingHorizontal: 14, paddingBottom: 8 }}>{x.notes}</T> : null}
                {x.sets.map((s, i) => {
                  if (s.kind !== 'warmup') n++;
                  return <SetRow key={s.id} s={s} i={i} u={u} on={cur?.s.id === s.id} prev={s.kind === 'warmup' ? undefined : pw.filter((q) => q.kind !== 'warmup')[n]} onPress={() => (cur?.s.id === s.id ? setSetMenu(s.id) : setSel(s.id))} onCheck={() => check(x.id, s.id)} />;
                })}
                <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line }}>
                  <Pressable onPress={() => addSet(x)} accessibilityRole="button" accessibilityLabel={`Add set to ${ex?.name ?? ''}`} style={({ pressed }) => ({ flex: 1, height: 46, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.raised : 'transparent' })}><Icon name="plus" size={17} color={c.silver} /><T k="small" color={c.silver}>{x.sets.length ? 'Repeat last set' : 'Add set'}</T></Pressable>
                  {!x.sets.some((s) => s.kind === 'warmup') && ex?.bar ? (
                    <Pressable
                      onPress={() => {
                        const top = Math.max(0, ...x.sets.map((s) => s.kg));
                        if (!top) return toast('Enter a working weight first', 'info');
                        const rk = activeRack();
                        patchEx(w, x.id, { sets: [...warmups(top, rk.barKg, smallestStep(rk)).map((s) => ({ id: makeId(), kind: 'warmup' as const, kg: s.kg, reps: s.reps, done: false })), ...x.sets] });
                        setSel(null);
                      }}
                      accessibilityRole="button" style={({ pressed }) => ({ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.raised : 'transparent' })}
                    ><T k="small" color={c.silver}>Add warm-ups</T></Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
          {w.exercises.length ? <Btn title="Add exercise" icon="plus" kind="ghost" onPress={() => setPicker({})} /> : null}
          <Btn title={live ? 'Discard session' : 'Delete session'} kind="danger" small onPress={() => void discard()} />
        </ScrollView>
        {cur ? <Console key={cur.s.id} w={w} x={cur.x} s={cur.s} i={cur.i} wide={wide} bottom={ins.bottom} onDone={() => check(cur.x.id, cur.s.id)} onMore={() => setSetMenu(cur.s.id)} /> : null}
      </View>
      {picker ? <ExercisePicker open onClose={() => setPicker(null)} onPick={addExercise} title={picker.replace ? 'Replace exercise' : 'Add exercise'} /> : null}
      {setHit ? <SetSheet w={w} x={setHit.x} s={setHit.s} onClose={() => setSetMenu(null)} /> : null}
      {exHit ? <ExerciseSheet w={w} x={exHit} onClose={() => setExMenu(null)} onReplace={() => { setExMenu(null); setPicker({ replace: exHit.id }); }} /> : null}
      <Sheet open={info} onClose={() => setInfo(false)} title="Session">
        <Field label="Name" value={w.name} onChange={(name) => get().patch('workouts', w.id, { name: name || 'Training session' })} max={60} />
        <Field label="Notes" value={w.notes ?? ''} onChange={(notes) => get().patch('workouts', w.id, { notes })} multiline placeholder="How did it feel?" />
      </Sheet>
    </View>
  );
}

const RPES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
function Console({ w, x, s, i, wide, bottom, onDone, onMore }: { w: Workout; x: WorkoutExercise; s: SetEntry; i: number; wide: boolean; bottom: number; onDone: () => void; onMore: () => void }) {
  const d = useData();
  const u = useUnit();
  const pr = usePrefs();
  const ex = d.ex[x.exerciseId];
  const rk = activeRack();
  const step = u === 'lb' ? 5 : smallestStep(rk);
  const up = (p: Partial<SetEntry>) => updateSet(w.id, x.id, s.id, p);
  const load = ex?.bar && s.kg >= rk.barKg ? loadBar(s.kg, rk) : null;
  const hint = !s.done && s.kind !== 'warmup' ? suggestWeight(d, x.exerciseId, s.reps || 5, s.target?.rpe ?? 8) : null;
  return (
    <View style={[{ backgroundColor: c.bg2, borderColor: c.lineStrong, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 + bottom, gap: 9 }, wide ? { width: 400, borderLeftWidth: 1, justifyContent: 'flex-start', padding: 22, gap: 16 } : { borderTopWidth: 1 }]}>
      <RestBar />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T k="h3" numberOfLines={1} color={catColor(ex)}>{ex?.name ?? 'Exercise'}</T>
          <T k="label" numberOfLines={1}>Set {i + 1} of {x.sets.length}, {KIND_LABEL[s.kind].toLowerCase()}{s.target?.pct ? `, ${r1(s.target.pct)}%` : ''}{s.target?.rpe ? `, aim RPE ${s.target.rpe}` : ''}</T>
        </View>
        <IconBtn name="more" label="Set options" onPress={onMore} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1.35 }}><Stepper label="weight" value={fromKg(s.kg, u)} step={step} suffix={u} width={50} onChange={(n) => up({ kg: toKg(n, u) })} /></View>
        <View style={{ flex: 1 }}><Stepper label="reps" value={s.reps} step={1} suffix="reps" int width={44} onChange={(reps) => up({ reps })} /></View>
      </View>
      {load || hint ? (
        <Pressable disabled={!hint} onPress={() => hint && up({ kg: hint.kg })} accessibilityRole={hint ? 'button' : undefined}>
          <T k="label" numberOfLines={2}>
            {load ? (load.plates.length ? `Each side: ${load.plates.map((p) => `${p.count > 1 ? `${p.count}×` : ''}${fromKg(p.kg, u)}`).join(' + ')}${load.missing ? ` (${fmt(load.missing, u)} short)` : ''}` : 'Empty bar') : ''}
            {hint && Math.abs(hint.kg - s.kg) > 0.1 ? <T k="label" color={c.orange}>{load ? '   ' : ''}Coach: {fmt(hint.kg, u)}. Tap to use.</T> : null}
          </T>
          {hint?.caution ? <T k="label" color={c.warn} numberOfLines={2}>{hint.caution}</T> : null}
        </Pressable>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
        <T k="label" style={{ width: 30 }}>{pr.effort === 'rpe' ? 'RPE' : 'RIR'}</T>
        {(pr.effort === 'rpe' ? RPES : [0, 1, 2, 3, 4, 5]).map((v) => {
          const on = pr.effort === 'rpe' ? s.rpe === v : s.rir === v;
          return (
            <Pressable key={v} onPress={() => { haptic('light'); up(pr.effort === 'rpe' ? { rpe: on ? undefined : v, rir: undefined } : { rir: on ? undefined : v, rpe: undefined }); }} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${pr.effort === 'rpe' ? 'RPE' : 'Reps in reserve'} ${v}`} style={{ minWidth: 44, height: 44, borderRadius: 4, borderWidth: 1, borderColor: on ? c.orange : c.lineStrong, backgroundColor: on ? alpha(c.orange, 0.22) : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ fontFamily: font.semi, fontSize: 17, color: on ? '#fff' : c.dim }}>{v}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <Btn title={s.done ? 'Undo set' : `Complete set${s.kg && s.reps ? `  ${fmt(s.kg, u, false)} × ${s.reps}` : ''}`} icon={s.done ? 'undo' : 'check'} kind={s.done ? 'soft' : 'main'} onPress={onDone} style={{ minHeight: 58 }} />
    </View>
  );
}

function SetSheet({ w, x, s, onClose }: { w: Workout; x: WorkoutExercise; s: SetEntry; onClose: () => void }) {
  const pr = usePrefs();
  const u = useUnit();
  const up = (p: Partial<SetEntry>) => updateSet(w.id, x.id, s.id, p);
  const vids = Object.values(get().db.videos).filter((v) => v.setId === s.id);
  const gear = s.gear ?? [];
  const i = x.sets.findIndex((q) => q.id === s.id);
  const move = (by: number) => {
    const n = [...x.sets];
    const [q] = n.splice(i, 1);
    n.splice(i + by, 0, q);
    patchEx(w, x.id, { sets: n });
  };
  return (
    <Sheet open onClose={onClose} title={`Set ${i + 1}, ${fmt(s.kg, u, false)} × ${s.reps}`}>
      <T k="strong">Type</T>
      <Chips options={SET_KINDS.map((v) => ({ v, label: KIND_LABEL[v] }))} value={s.kind} onChange={(kind) => up({ kind })} />
      <T k="strong">Equipment</T>
      <Chips multi options={(Object.entries(GEAR_LABEL) as [Gear, string][]).map(([v, label]) => ({ v, label }))} value={gear} onChange={(g) => up({ gear: gear.includes(g) ? gear.filter((k) => k !== g) : [...gear, g] })} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><NumField label="RPE (6–10)" value={s.rpe} lo={1} hi={10} onChange={(n) => up({ rpe: n === undefined ? undefined : Math.round(n * 2) / 2 })} /></View>
        <Field style={{ flex: 1 }} label="Reps in reserve" numeric value={s.rir === undefined ? '' : String(s.rir)} onChange={(t) => { const n = parseNum(t); if (!t) up({ rir: undefined }); else if (n !== undefined && n <= 10) up({ rir: Math.round(n) }); }} />
        <Field style={{ flex: 1 }} label="Rest (sec)" numeric value={s.rest === undefined ? '' : String(s.rest)} onChange={(t) => { const n = parseNum(t); if (!t) up({ rest: undefined }); else if (n !== undefined && n <= 3600) up({ rest: Math.round(n) }); }} placeholder={String(pr.restSec)} />
      </View>
      <Field label="Notes" value={s.notes ?? ''} onChange={(notes) => up({ notes: notes || undefined })} multiline placeholder="Bar path, depth, speed..." />
      <ToggleRow title="Missed lift" sub="Kept in the log, never counted as a record" value={!!s.missed} onChange={(v) => up(v ? { missed: true, done: true, doneAt: s.doneAt ?? nowMs() } : { missed: undefined })} last />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn small kind="ghost" icon="video" title={vids.length ? `Videos (${vids.length})` : 'Attach video'} onPress={() => { onClose(); go(vids.length ? `/video/${vids[0].id}` : `/videos?set=${s.id}&workout=${w.id}&exercise=${x.exerciseId}&kg=${s.kg}&reps=${s.reps}`); }} />
        <Btn small kind="ghost" icon="copy" title="Duplicate" onPress={() => { patchEx(w, x.id, { sets: [...x.sets.slice(0, i + 1), { ...s, id: makeId(), done: false, doneAt: undefined, missed: undefined, notes: undefined, videoId: undefined }, ...x.sets.slice(i + 1)] }); onClose(); }} />
        <Btn small kind="ghost" icon="up" title="Up" disabled={i === 0} onPress={() => move(-1)} />
        <Btn small kind="ghost" icon="down" title="Down" disabled={i === x.sets.length - 1} onPress={() => move(1)} />
        <Btn small kind="danger" icon="trash" title="Delete set" onPress={() => { patchEx(w, x.id, { sets: x.sets.filter((q) => q.id !== s.id) }); onClose(); }} />
      </View>
    </Sheet>
  );
}

function ExerciseSheet({ w, x, onClose, onReplace }: { w: Workout; x: WorkoutExercise; onClose: () => void; onReplace: () => void }) {
  const d = useData();
  const pr = usePrefs();
  const ex: Exercise | undefined = d.ex[x.exerciseId];
  const i = w.exercises.findIndex((q) => q.id === x.id);
  const t = x.technique ?? {};
  const tech = (p: Partial<Technique>) => patchEx(w, x.id, { technique: { ...t, ...p } });
  const move = (by: number) => save(w, (l) => {
    const n = [...l];
    const [q] = n.splice(i, 1);
    n.splice(i + by, 0, q);
    return n;
  });
  const letters = ['A', 'B', 'C', 'D'];
  const pick = <V extends string>(cur: V | undefined, v: V) => (cur === v ? undefined : v);
  return (
    <Sheet open onClose={onClose} title={ex?.name ?? 'Exercise'}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn small kind="ghost" icon="up" title="Move up" disabled={i === 0} onPress={() => move(-1)} />
        <Btn small kind="ghost" icon="down" title="Move down" disabled={i === w.exercises.length - 1} onPress={() => move(1)} />
        <Btn small kind="ghost" icon="undo" title="Replace" onPress={onReplace} />
        <Btn small kind="danger" icon="trash" title="Remove" onPress={() => { save(w, (l) => l.filter((q) => q.id !== x.id)); onClose(); }} />
      </View>
      <T k="strong">Superset</T>
      <Chips options={[{ v: '', label: 'None' }, ...letters.map((v) => ({ v, label: v }))]} value={x.superset ?? ''} onChange={(v) => patchEx(w, x.id, { superset: v || undefined })} />
      <Field label="Rest after each set (seconds)" numeric value={x.restSec === undefined ? '' : String(x.restSec)} placeholder={String(pr.restSec)} onChange={(s) => { const n = parseNum(s); if (!s) patchEx(w, x.id, { restSec: undefined }); else if (n !== undefined && n <= 900) patchEx(w, x.id, { restSec: Math.round(n) }); }} />
      {ex?.category === 'squat' ? (
        <>
          <T k="strong">Stance</T>
          <Chips options={(['narrow', 'medium', 'wide'] as const).map((v) => ({ v, label: v[0].toUpperCase() + v.slice(1) }))} value={t.stance} onChange={(v) => tech({ stance: pick(t.stance, v) })} />
        </>
      ) : null}
      {ex?.category === 'bench' ? (
        <>
          <T k="strong">Grip width</T>
          <Chips options={(['close', 'medium', 'wide', 'max'] as const).map((v) => ({ v, label: v === 'max' ? 'Max legal' : v[0].toUpperCase() + v.slice(1) }))} value={t.grip} onChange={(v) => tech({ grip: pick(t.grip, v) })} />
          <T k="strong">Style</T>
          <Chips options={[{ v: 'paused', label: 'Paused' }, { v: 'touch-and-go', label: 'Touch-and-go' }]} value={t.style as string} onChange={(v) => tech({ style: pick(t.style as string, v) as Technique['style'] })} />
          <NumField label="Pause (seconds)" value={t.pauseSec} lo={0} hi={20} onChange={(pauseSec) => tech({ pauseSec })} />
          <ToggleRow title="Competition commands" sub="Start, press, rack" value={!!t.commands} onChange={(commands) => tech({ commands })} last />
          <Field label="Arch and setup" value={t.setup ?? ''} onChange={(setup) => tech({ setup })} placeholder="Feet, arch, unrack..." />
        </>
      ) : null}
      {ex?.category === 'deadlift' ? (
        <>
          <T k="strong">Stance</T>
          <Chips options={[{ v: 'conventional', label: 'Conventional' }, { v: 'sumo', label: 'Sumo' }]} value={t.stance as string} onChange={(v) => tech({ stance: pick(t.stance as string, v) as Technique['stance'] })} />
          <T k="strong">Reps</T>
          <Chips options={[{ v: 'dead-stop', label: 'Dead stop' }, { v: 'touch-and-go', label: 'Touch-and-go' }]} value={t.style as string} onChange={(v) => tech({ style: pick(t.style as string, v) as Technique['style'] })} />
          <T k="strong">Grip</T>
          <Chips options={[{ v: 'double-overhand', label: 'Double overhand' }, { v: 'mixed', label: 'Mixed' }, { v: 'hook', label: 'Hook' }]} value={t.hold} onChange={(v) => tech({ hold: pick(t.hold as string, v) as Technique['hold'] })} />
        </>
      ) : null}
      <Field label="Technique notes" value={x.notes ?? ''} onChange={(notes) => patchEx(w, x.id, { notes: notes || undefined })} multiline placeholder="Cues to remember next time" />
      {ex && !ex.main && ex.category !== 'accessory' ? <T k="label">A variation: it has its own records and does not change your {ex.category} record. {d.ex[DEFAULT_MAIN[ex.category]]?.name} does.</T> : null}
    </Sheet>
  );
}
