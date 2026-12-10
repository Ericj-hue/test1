import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { exerciseMap, LIBRARY, LIFT_SHORT, LIFTS, makeId, type Category, type Exercise, type Muscle } from '@/engine';
import { get, useApp, useDb } from '@/store';
import { c, LIFT_TEXT } from '@/theme';
import { Icon } from './Icon';
import { Btn, Chips, Field, Sheet, T, toast } from './ui';

export const MUSCLES: Record<Muscle, string> = { quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', lowerBack: 'Lower back', upperBack: 'Upper back', chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', core: 'Core', calves: 'Calves' };
export const CATS: { v: Category | 'all' | 'custom'; label: string }[] = [{ v: 'all', label: 'All' }, ...LIFTS.map((l) => ({ v: l, label: LIFT_SHORT[l] })), { v: 'accessory', label: 'Accessory' }, { v: 'custom', label: 'Mine' }];
export const catColor = (x: Exercise | undefined) => (x && x.category !== 'accessory' ? LIFT_TEXT[x.category] : c.silver);

export function useExercises(): Exercise[] {
  const custom = useApp((s) => s.db.exercises);
  return [...LIBRARY, ...Object.values(custom)];
}
export function filterExercises(all: Exercise[], q: string, cat: string): Exercise[] {
  const s = q.trim().toLowerCase();
  return all.filter((x) => (cat === 'all' || (cat === 'custom' ? x.custom : x.category === cat)) && (!s || x.name.toLowerCase().includes(s) || x.muscles.some((m) => MUSCLES[m].toLowerCase().includes(s))));
}

export function ExerciseEditor({ open, onClose, edit, onSaved, initial = '' }: { open: boolean; onClose: () => void; edit?: Exercise; onSaved?: (x: Exercise) => void; initial?: string }) {
  const [name, setName] = useState(edit?.name ?? initial);
  const [cat, setCat] = useState<Category>(edit?.category ?? 'accessory');
  const [muscles, setMuscles] = useState<Muscle[]>(edit?.muscles ?? []);
  const [bar, setBar] = useState(edit?.bar ?? true);
  const all = useExercises();
  const save = () => {
    const n = name.trim();
    if (!n) return toast('Give the exercise a name', 'bad');
    if (all.some((x) => x.name.toLowerCase() === n.toLowerCase() && x.id !== edit?.id)) return toast('There is already an exercise with that name', 'bad');
    const x: Exercise = { id: edit?.id ?? `c${makeId()}`, modifiedAt: 0, name: n, category: cat, muscles, bar, custom: true };
    get().put('exercises', x);
    onSaved?.(x);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={edit ? 'Edit exercise' : 'New exercise'} footer={<Btn title="Save exercise" onPress={save} />}>
      <Field label="Name" value={name} onChange={setName} max={50} />
      <T k="strong">Counts as a variation of</T>
      <Chips options={CATS.filter((x) => x.v !== 'all' && x.v !== 'custom') as { v: Category; label: string }[]} value={cat} onChange={setCat} />
      <T k="strong">Muscles, main one first</T>
      <Chips multi options={(Object.entries(MUSCLES) as [Muscle, string][]).map(([v, label]) => ({ v, label }))} value={muscles} onChange={(m) => setMuscles(muscles.includes(m) ? muscles.filter((x) => x !== m) : [...muscles, m])} />
      <Chips options={[{ v: 'bar', label: 'Barbell' }, { v: 'other', label: 'Other equipment' }]} value={bar ? 'bar' : 'other'} onChange={(v) => setBar(v === 'bar')} />
    </Sheet>
  );
}

export function ExercisePicker({ open, onClose, onPick, title = 'Add exercise' }: { open: boolean; onClose: () => void; onPick: (id: string) => void; title?: string }) {
  const db = useDb();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const [make, setMake] = useState(false);
  const all = useExercises();
  const ex = exerciseMap(db.exercises);
  const recent = [...new Set(Object.values(db.workouts).sort((a, b) => b.startedAt - a.startedAt).slice(0, 12).flatMap((w) => w.exercises.map((x) => x.exerciseId)))].filter((id) => ex[id]).slice(0, 6);
  const list = filterExercises(all, q, cat);
  const pick = (id: string) => {
    setQ('');
    onPick(id);
  };
  const row = (x: Exercise) => (
    <Pressable key={x.id} onPress={() => pick(x.id)} accessibilityRole="button" accessibilityLabel={x.name} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.raised : 'transparent' })}>
      <Icon name={x.category === 'accessory' ? 'train' : x.category} size={19} color={catColor(x)} />
      <View style={{ flex: 1 }}>
        <T k="strong">{x.name}</T>
        <T k="label">{x.muscles.map((m) => MUSCLES[m]).join(', ')}</T>
      </View>
      {x.main ? <T k="label" color={catColor(x)}>Record lift</T> : x.custom ? <T k="label">Mine</T> : null}
    </Pressable>
  );
  return (
    <>
      <Sheet open={open && !make} onClose={onClose} title={title} footer={<Btn title="Create my own" icon="plus" kind="ghost" onPress={() => setMake(true)} />}>
        <Field value={q} onChange={setQ} placeholder="Search name or muscle" />
        <Chips wrap={false} options={CATS} value={cat} onChange={setCat} />
        {!q && cat === 'all' && recent.length ? (
          <View>
            <T k="label">Recent</T>
            {recent.map((id) => row(ex[id]))}
            <T k="label" style={{ marginTop: 14 }}>All exercises</T>
          </View>
        ) : null}
        <View>{list.map(row)}</View>
        {!list.length ? <T k="small" center>Nothing matches. Create it below.</T> : null}
      </Sheet>
      {make ? <ExerciseEditor open onClose={() => setMake(false)} initial={q} onSaved={(x) => pick(x.id)} /> : null}
    </>
  );
}
